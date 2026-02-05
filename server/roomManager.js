/**
 * Room Manager - Handles all room and player management
 */

class RoomManager {
    constructor() {
        this.rooms = new Map();
        this.playerRooms = new Map(); // Maps socket ID to room code
    }

    /**
     * Generate a unique 6-character room code
     */
    generateRoomCode() {
        const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code;
        do {
            code = '';
            for (let i = 0; i < 6; i++) {
                code += characters.charAt(Math.floor(Math.random() * characters.length));
            }
        } while (this.rooms.has(code));
        return code;
    }

    /**
     * Create a new room
     */
    createRoom(hostSocketId, hostName) {
        const roomCode = this.generateRoomCode();
        const room = {
            code: roomCode,
            hostId: hostSocketId,
            players: new Map(),
            gameState: 'lobby', // lobby, playing, paused, ended
            itPlayerId: null,
            arenaWidth: 1200,
            arenaHeight: 600,
            createdAt: Date.now(),
            // Timer settings
            gameDuration: 120, // seconds
            gameStartTime: null,
            gameEndTime: null,
            // Scoring - tracks time each player was NOT IT
            scores: new Map()
        };

        // Add host as first player
        const hostPlayer = this.createPlayer(hostSocketId, hostName, room);
        room.players.set(hostSocketId, hostPlayer);

        this.rooms.set(roomCode, room);
        this.playerRooms.set(hostSocketId, roomCode);

        return { roomCode, player: hostPlayer, room };
    }

    /**
     * Create a player object with random spawn position
     */
    createPlayer(socketId, name, room) {
        const padding = 50;
        const groundY = 560; // Ground level
        const playerHeight = 35; // Smaller character height
        return {
            id: socketId,
            name: name || `Player${Math.floor(Math.random() * 1000)}`,
            x: padding + Math.random() * (room.arenaWidth - padding * 2),
            y: groundY - playerHeight / 2, // Spawn on the ground
            vx: 0,
            vy: 0,
            isIt: false,
            color: this.getPlayerColor(room.players.size),
            radius: 20,
            speed: 200,
            facingRight: true,
            onGround: true,
            lastUpdate: Date.now()
        };
    }

    /**
     * Get a color for a player based on index
     */
    getPlayerColor(index) {
        const colors = ['#4A90D9', '#50C878', '#FFD700', '#FF69B4', '#9370DB', '#20B2AA'];
        return colors[index % colors.length];
    }

    /**
     * Join an existing room
     */
    joinRoom(roomCode, socketId, playerName) {
        const room = this.rooms.get(roomCode.toUpperCase());
        
        if (!room) {
            return { success: false, error: 'Room not found' };
        }

        if (room.players.size >= 6) {
            return { success: false, error: 'Room is full (max 6 players)' };
        }

        if (room.gameState === 'playing') {
            return { success: false, error: 'Game already in progress' };
        }

        const player = this.createPlayer(socketId, playerName, room);
        room.players.set(socketId, player);
        this.playerRooms.set(socketId, roomCode.toUpperCase());

        return { success: true, player, room };
    }

    /**
     * Remove a player from their room
     */
    removePlayer(socketId) {
        const roomCode = this.playerRooms.get(socketId);
        if (!roomCode) return null;

        const room = this.rooms.get(roomCode);
        if (!room) return null;

        const wasIt = room.players.get(socketId)?.isIt;
        room.players.delete(socketId);
        this.playerRooms.delete(socketId);

        // If room is empty, delete it
        if (room.players.size === 0) {
            this.rooms.delete(roomCode);
            return { room: null, newIt: null, roomDeleted: true };
        }

        // If the IT player left, assign new IT
        let newIt = null;
        if (wasIt && room.gameState === 'playing') {
            const players = Array.from(room.players.values());
            newIt = players[Math.floor(Math.random() * players.length)];
            newIt.isIt = true;
            room.itPlayerId = newIt.id;
        }

        // If host left, assign new host
        if (room.hostId === socketId) {
            room.hostId = room.players.keys().next().value;
        }

        return { room, newIt, roomDeleted: false };
    }

    /**
     * Get room by code
     */
    getRoom(roomCode) {
        return this.rooms.get(roomCode.toUpperCase());
    }

    /**
     * Get room by player socket ID
     */
    getRoomByPlayer(socketId) {
        const roomCode = this.playerRooms.get(socketId);
        return roomCode ? this.rooms.get(roomCode) : null;
    }

    /**
     * Start the game
     */
    startGame(roomCode, duration = 120) {
        const room = this.rooms.get(roomCode);
        if (!room || room.players.size < 2) {
            return { success: false, error: 'Need at least 2 players to start' };
        }

        room.gameState = 'playing';
        room.gameDuration = duration;
        room.gameStartTime = Date.now();
        room.gameEndTime = room.gameStartTime + (duration * 1000);

        // Initialize scores for all players
        room.scores = new Map();
        room.players.forEach((player, id) => {
            room.scores.set(id, {
                oderId: id,
                name: player.name,
                timeNotIt: 0,
                tagsMade: 0,
                lastScoreUpdate: Date.now()
            });
        });

        // Reset player positions
        const padding = 50;
        let index = 0;
        room.players.forEach(player => {
            player.x = padding + Math.random() * (room.arenaWidth - padding * 2);
            player.y = padding + Math.random() * (room.arenaHeight - padding * 2);
            player.vx = 0;
            player.vy = 0;
            player.isIt = false;
            index++;
        });

        // Randomly select IT player
        const players = Array.from(room.players.values());
        const itPlayer = players[Math.floor(Math.random() * players.length)];
        itPlayer.isIt = true;
        room.itPlayerId = itPlayer.id;

        return { success: true, room, itPlayerId: itPlayer.id };
    }

    /**
     * Update player position
     */
    updatePlayerPosition(socketId, x, y, vx, vy) {
        const room = this.getRoomByPlayer(socketId);
        if (!room) return null;

        const player = room.players.get(socketId);
        if (!player) return null;

        // Clamp position within arena bounds
        player.x = Math.max(player.radius, Math.min(room.arenaWidth - player.radius, x));
        player.y = Math.max(player.radius, Math.min(room.arenaHeight - player.radius, y));
        player.vx = vx;
        player.vy = vy;
        player.lastUpdate = Date.now();

        return { player, room };
    }

    /**
     * Check for tag collision between IT and other players
     * Uses character hitbox - requires separation before re-tagging same person
     */
    checkTagCollision(room) {
        if (room.gameState !== 'playing') return null;

        const itPlayer = room.players.get(room.itPlayerId);
        if (!itPlayer) return null;

        // Character hitbox dimensions (smaller character)
        const playerWidth = 20;
        const playerHeight = 35;
        const tagBonus = 8; // Extra pixels for easier tagging
        const separationDistance = 60; // Must be this far apart before can tag again

        // Track who IT player is currently touching
        const currentlyTouching = new Set();

        for (const [id, player] of room.players) {
            if (id === room.itPlayerId) continue;

            // Check rectangular collision (character hitboxes)
            const itLeft = itPlayer.x - playerWidth / 2 - tagBonus;
            const itRight = itPlayer.x + playerWidth / 2 + tagBonus;
            const itTop = itPlayer.y - playerHeight / 2 - tagBonus;
            const itBottom = itPlayer.y + playerHeight / 2 + tagBonus;

            const pLeft = player.x - playerWidth / 2;
            const pRight = player.x + playerWidth / 2;
            const pTop = player.y - playerHeight / 2;
            const pBottom = player.y + playerHeight / 2;

            // Check overlap
            const isTouching = itLeft < pRight && itRight > pLeft && itTop < pBottom && itBottom > pTop;
            
            if (isTouching) {
                currentlyTouching.add(id);
                
                // Check if this player was recently tagged and hasn't separated yet
                if (itPlayer.lastTaggedPlayer === id && !itPlayer.hasSeparated) {
                    continue; // Skip - still in contact with the person who just got tagged
                }
                
                // Tag occurred!
                const previousItId = room.itPlayerId;
                
                itPlayer.isIt = false;
                player.isIt = true;
                room.itPlayerId = player.id;
                
                // Mark who the new IT was just tagged by (to prevent instant tag-back)
                player.lastTaggedPlayer = previousItId;
                player.hasSeparated = false;

                // Teleport the OLD IT (who just tagged) to a random safe location
                const arenaWidth = room.arenaWidth || 1200;
                const arenaHeight = room.arenaHeight || 600;
                const minDistance = 200; // Minimum distance from the new IT
                
                let newX, newY, attempts = 0;
                do {
                    newX = 100 + Math.random() * (arenaWidth - 200);
                    newY = 300 + Math.random() * 200; // Keep in playable area
                    const dx = newX - player.x;
                    const dy = newY - player.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist >= minDistance) break;
                    attempts++;
                } while (attempts < 10);
                
                itPlayer.x = newX;
                itPlayer.y = newY;

                return {
                    previousIt: previousItId,
                    newIt: player.id,
                    tagX: (itPlayer.x + player.x) / 2,
                    tagY: (itPlayer.y + player.y) / 2,
                    teleportedPlayer: previousItId,
                    teleportX: newX,
                    teleportY: newY,
                    room
                };
            } else {
                // Check if they've separated enough
                const dx = itPlayer.x - player.x;
                const dy = itPlayer.y - player.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance > separationDistance && itPlayer.lastTaggedPlayer === id) {
                    itPlayer.hasSeparated = true;
                }
            }
        }

        return null;
    }

    /**
     * Get serializable room state
     */
    serializeRoom(room) {
        return {
            code: room.code,
            hostId: room.hostId,
            players: Array.from(room.players.values()),
            gameState: room.gameState,
            itPlayerId: room.itPlayerId,
            arenaWidth: room.arenaWidth,
            arenaHeight: room.arenaHeight,
            gameDuration: room.gameDuration,
            gameEndTime: room.gameEndTime,
            timeRemaining: this.getTimeRemaining(room)
        };
    }

    /**
     * Get all players in a room as array
     */
    getPlayersArray(room) {
        return Array.from(room.players.values());
    }

    /**
     * Set game duration
     */
    setGameDuration(roomCode, duration) {
        const room = this.rooms.get(roomCode);
        if (room) {
            room.gameDuration = Math.max(10, Math.min(600, duration));
            return true;
        }
        return false;
    }

    /**
     * Get remaining time in seconds
     */
    getTimeRemaining(room) {
        if (!room || room.gameState !== 'playing' || !room.gameEndTime) {
            return 0;
        }
        return Math.max(0, Math.ceil((room.gameEndTime - Date.now()) / 1000));
    }

    /**
     * Check if game has ended
     */
    checkGameEnded(room) {
        if (!room || room.gameState !== 'playing') return false;
        return Date.now() >= room.gameEndTime;
    }

    /**
     * Update player scores (called periodically)
     */
    updateScores(room) {
        if (!room || room.gameState !== 'playing') return;

        const now = Date.now();
        room.players.forEach((player, id) => {
            const score = room.scores.get(id);
            if (score) {
                // Add time to score if player is NOT IT
                if (!player.isIt) {
                    score.timeNotIt += (now - score.lastScoreUpdate) / 1000;
                }
                score.lastScoreUpdate = now;
            }
        });
    }

    /**
     * End the game and calculate final scores
     */
    endGame(room) {
        if (!room) return null;

        room.gameState = 'ended';
        this.updateScores(room);

        // Get sorted scores
        const finalScores = Array.from(room.scores.values())
            .map(score => ({
                playerId: score.playerId,
                name: score.name,
                timeNotIt: Math.round(score.timeNotIt),
                tagsMade: score.tagsMade
            }))
            .sort((a, b) => b.timeNotIt - a.timeNotIt);

        return finalScores;
    }

    /**
     * Record a tag
     */
    recordTag(room, taggerId) {
        if (!room || !room.scores) return;
        const score = room.scores.get(taggerId);
        if (score) {
            score.tagsMade++;
        }
        // Update last score update time for all players when tag happens
        this.updateScores(room);
    }

    /**
     * Reset room for a new game
     */
    resetForNewGame(roomCode) {
        const room = this.rooms.get(roomCode);
        if (!room) return false;

        room.gameState = 'lobby';
        room.itPlayerId = null;
        room.gameStartTime = null;
        room.gameEndTime = null;
        room.scores = new Map();

        // Reset player positions
        const padding = 50;
        room.players.forEach(player => {
            player.x = padding + Math.random() * (room.arenaWidth - padding * 2);
            player.y = padding + Math.random() * (room.arenaHeight - padding * 2);
            player.vx = 0;
            player.vy = 0;
            player.isIt = false;
        });

        return true;
    }
}

module.exports = RoomManager;