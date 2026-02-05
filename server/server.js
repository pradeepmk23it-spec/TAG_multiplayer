/**
 * Tag Game Server
 * Real-time multiplayer tag game using Socket.IO
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const RoomManager = require('./roomManager');

const app = express();
const server = http.createServer(app);

// Configure CORS for Socket.IO
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    },
    pingTimeout: 60000,
    pingInterval: 25000
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// Initialize room manager
const roomManager = new RoomManager();

// Serve the game client
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'ok', rooms: roomManager.rooms.size });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`Player connected: ${socket.id}`);

    /**
     * Create a new room
     */
    socket.on('createRoom', (data) => {
        const { playerName } = data;
        const result = roomManager.createRoom(socket.id, playerName);
        
        socket.join(result.roomCode);
        
        socket.emit('roomCreated', {
            roomCode: result.roomCode,
            player: result.player,
            room: roomManager.serializeRoom(result.room)
        });

        console.log(`Room ${result.roomCode} created by ${playerName}`);
    });

    /**
     * Join an existing room
     */
    socket.on('joinRoom', (data) => {
        const { roomCode, playerName } = data;
        const result = roomManager.joinRoom(roomCode, socket.id, playerName);

        if (!result.success) {
            socket.emit('joinError', { error: result.error });
            return;
        }

        socket.join(roomCode.toUpperCase());

        // Notify the joining player
        socket.emit('roomJoined', {
            roomCode: roomCode.toUpperCase(),
            player: result.player,
            room: roomManager.serializeRoom(result.room)
        });

        // Notify other players in the room
        socket.to(roomCode.toUpperCase()).emit('playerJoined', {
            player: result.player,
            players: roomManager.getPlayersArray(result.room)
        });

        console.log(`${playerName} joined room ${roomCode}`);
    });

    /**
     * Set game duration (host only)
     */
    socket.on('setDuration', (data) => {
        const { duration } = data;
        const room = roomManager.getRoomByPlayer(socket.id);
        
        if (!room) return;
        if (room.hostId !== socket.id) return;
        
        roomManager.setGameDuration(room.code, duration);
        
        io.to(room.code).emit('durationChanged', {
            duration: room.gameDuration
        });
    });

    /**
     * Start the game (host only)
     */
    socket.on('startGame', () => {
        const room = roomManager.getRoomByPlayer(socket.id);
        
        if (!room) {
            socket.emit('gameError', { error: 'Room not found' });
            return;
        }

        if (room.hostId !== socket.id) {
            socket.emit('gameError', { error: 'Only the host can start the game' });
            return;
        }

        const result = roomManager.startGame(room.code, room.gameDuration);

        if (!result.success) {
            socket.emit('gameError', { error: result.error });
            return;
        }

        io.to(room.code).emit('gameStarted', {
            room: roomManager.serializeRoom(result.room),
            itPlayerId: result.itPlayerId,
            duration: room.gameDuration,
            endTime: room.gameEndTime
        });

        console.log(`Game started in room ${room.code}`);
    });

    /**
     * Handle player movement updates
     */
    socket.on('playerMove', (data) => {
        const { x, y, vx, vy } = data;
        const result = roomManager.updatePlayerPosition(socket.id, x, y, vx, vy);

        if (!result) return;

        // Broadcast position to other players in the room
        socket.to(result.room.code).emit('playerMoved', {
            playerId: socket.id,
            x: result.player.x,
            y: result.player.y,
            vx: result.player.vx,
            vy: result.player.vy
        });

        // Check for tag collisions
        const tagResult = roomManager.checkTagCollision(result.room);
        if (tagResult) {
            // Record the tag for scoring
            roomManager.recordTag(result.room, tagResult.previousIt);
            
            io.to(result.room.code).emit('tagOccurred', {
                previousIt: tagResult.previousIt,
                newIt: tagResult.newIt,
                players: roomManager.getPlayersArray(tagResult.room)
            });

            console.log(`Tag! New IT: ${tagResult.newIt}`);
        }
    });

    /**
     * Play again (host only)
     */
    socket.on('playAgain', () => {
        const room = roomManager.getRoomByPlayer(socket.id);
        if (!room) return;
        if (room.hostId !== socket.id) return;

        const result = roomManager.startGame(room.code, room.gameDuration);
        if (result.success) {
            io.to(room.code).emit('gameStarted', {
                room: roomManager.serializeRoom(result.room),
                itPlayerId: result.itPlayerId,
                duration: room.gameDuration,
                endTime: room.gameEndTime
            });
        }
    });

    /**
     * Back to lobby
     */
    socket.on('backToLobby', () => {
        const room = roomManager.getRoomByPlayer(socket.id);
        if (!room) return;
        if (room.hostId !== socket.id) return;

        roomManager.resetForNewGame(room.code);
        io.to(room.code).emit('returnToLobby', {
            room: roomManager.serializeRoom(room)
        });
    });

    /**
     * Handle player input (for server-side validation if needed)
     */
    socket.on('playerInput', (data) => {
        // Forward input to room for potential server-side processing
        const room = roomManager.getRoomByPlayer(socket.id);
        if (room) {
            socket.to(room.code).emit('remotePlayerInput', {
                playerId: socket.id,
                input: data
            });
        }
    });

    /**
     * Handle chat messages
     */
    socket.on('chatMessage', (data) => {
        const room = roomManager.getRoomByPlayer(socket.id);
        if (!room) return;

        const player = room.players.get(socket.id);
        if (!player) return;

        io.to(room.code).emit('chatMessage', {
            playerId: socket.id,
            playerName: player.name,
            message: data.message,
            timestamp: Date.now()
        });
    });

    /**
     * Handle player disconnect
     */
    socket.on('disconnect', () => {
        console.log(`Player disconnected: ${socket.id}`);

        const result = roomManager.removePlayer(socket.id);
        
        if (result && !result.roomDeleted && result.room) {
            // Notify remaining players
            io.to(result.room.code).emit('playerLeft', {
                playerId: socket.id,
                players: roomManager.getPlayersArray(result.room),
                newHostId: result.room.hostId
            });

            // If IT player left during game, notify about new IT
            if (result.newIt) {
                io.to(result.room.code).emit('newIt', {
                    newItId: result.newIt.id,
                    players: roomManager.getPlayersArray(result.room)
                });
            }
        }
    });

    /**
     * Leave room voluntarily
     */
    socket.on('leaveRoom', () => {
        const room = roomManager.getRoomByPlayer(socket.id);
        if (!room) return;

        const roomCode = room.code;
        socket.leave(roomCode);

        const result = roomManager.removePlayer(socket.id);
        
        socket.emit('leftRoom');

        if (result && !result.roomDeleted && result.room) {
            io.to(roomCode).emit('playerLeft', {
                playerId: socket.id,
                players: roomManager.getPlayersArray(result.room),
                newHostId: result.room.hostId
            });

            if (result.newIt) {
                io.to(roomCode).emit('newIt', {
                    newItId: result.newIt.id,
                    players: roomManager.getPlayersArray(result.room)
                });
            }
        }
    });

    /**
     * Request current game state (for reconnection)
     */
    socket.on('requestGameState', () => {
        const room = roomManager.getRoomByPlayer(socket.id);
        if (!room) {
            socket.emit('gameStateError', { error: 'Not in a room' });
            return;
        }

        socket.emit('gameState', {
            room: roomManager.serializeRoom(room)
        });
    });
});

// Game tick - periodic state sync (every 50ms = 20 ticks per second)
setInterval(() => {
    roomManager.rooms.forEach((room, code) => {
        if (room.gameState === 'playing') {
            // Update scores
            roomManager.updateScores(room);

            // Check if game time has ended
            if (roomManager.checkGameEnded(room)) {
                const finalScores = roomManager.endGame(room);
                io.to(code).emit('gameEnded', {
                    scores: finalScores,
                    winner: finalScores[0]
                });
                return;
            }

            // Check for any tag collisions that might have been missed
            const tagResult = roomManager.checkTagCollision(room);
            if (tagResult) {
                roomManager.recordTag(room, tagResult.previousIt);
                io.to(code).emit('tagOccurred', {
                    previousIt: tagResult.previousIt,
                    newIt: tagResult.newIt,
                    players: roomManager.getPlayersArray(tagResult.room)
                });
            }

            // Broadcast full game state periodically for sync
            io.to(code).emit('gameSync', {
                players: roomManager.getPlayersArray(room),
                itPlayerId: room.itPlayerId,
                timeRemaining: roomManager.getTimeRemaining(room),
                timestamp: Date.now()
            });
        }
    });
}, 50);

// Clean up stale rooms (rooms older than 2 hours with no activity)
setInterval(() => {
    const now = Date.now();
    const maxAge = 2 * 60 * 60 * 1000; // 2 hours

    roomManager.rooms.forEach((room, code) => {
        if (room.players.size === 0 || now - room.createdAt > maxAge) {
            roomManager.rooms.delete(code);
            console.log(`Cleaned up stale room: ${code}`);
        }
    });
}, 60000); // Check every minute

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🎮 Tag Game Server running on port ${PORT}`);
    console.log(`   Local: http://localhost:${PORT}`);
});

module.exports = { app, server, io };
