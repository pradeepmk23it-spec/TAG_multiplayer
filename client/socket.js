/**
 * Socket Manager - Handles all WebSocket communication with the server
 */

class SocketManager {
    constructor() {
        this.socket = null;
        this.connected = false;
        this.roomCode = null;
        this.playerId = null;
        this.callbacks = {};
    }

    /**
     * Connect to the game server
     */
    connect() {
        // Determine server URL based on environment
        const serverUrl = window.location.hostname === 'localhost' 
            ? 'http://localhost:3000'
            : window.location.origin;

        this.socket = io(serverUrl, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 1000
        });

        this.setupEventListeners();
        return this;
    }

    /**
     * Set up all socket event listeners
     */
    setupEventListeners() {
        // Connection events
        this.socket.on('connect', () => {
            console.log('Connected to server:', this.socket.id);
            this.connected = true;
            this.playerId = this.socket.id;
            this.updateConnectionStatus('connected');
            this.trigger('connected', { id: this.socket.id });
        });

        this.socket.on('disconnect', (reason) => {
            console.log('Disconnected from server:', reason);
            this.connected = false;
            this.updateConnectionStatus('disconnected');
            this.trigger('disconnected', { reason });
        });

        this.socket.on('connect_error', (error) => {
            console.error('Connection error:', error);
            this.updateConnectionStatus('error');
            this.trigger('connectionError', { error });
        });

        this.socket.on('reconnect', (attemptNumber) => {
            console.log('Reconnected after', attemptNumber, 'attempts');
            this.connected = true;
            this.updateConnectionStatus('connected');
            this.trigger('reconnected', { attempts: attemptNumber });
        });

        // Room events
        this.socket.on('roomCreated', (data) => {
            console.log('Room created:', data.roomCode);
            this.roomCode = data.roomCode;
            this.trigger('roomCreated', data);
        });

        this.socket.on('roomJoined', (data) => {
            console.log('Joined room:', data.roomCode);
            this.roomCode = data.roomCode;
            this.trigger('roomJoined', data);
        });

        this.socket.on('joinError', (data) => {
            console.error('Join error:', data.error);
            this.trigger('joinError', data);
        });

        this.socket.on('playerJoined', (data) => {
            console.log('Player joined:', data.player.name);
            this.trigger('playerJoined', data);
        });

        this.socket.on('playerLeft', (data) => {
            console.log('Player left:', data.playerId);
            this.trigger('playerLeft', data);
        });

        this.socket.on('leftRoom', () => {
            console.log('Left room');
            this.roomCode = null;
            this.trigger('leftRoom', {});
        });

        // Game events
        this.socket.on('gameStarted', (data) => {
            console.log('Game started! IT player:', data.itPlayerId);
            this.trigger('gameStarted', data);
        });

        this.socket.on('gameError', (data) => {
            console.error('Game error:', data.error);
            this.trigger('gameError', data);
        });

        this.socket.on('playerMoved', (data) => {
            this.trigger('playerMoved', data);
        });

        this.socket.on('gameSync', (data) => {
            this.trigger('gameSync', data);
        });

        this.socket.on('tagOccurred', (data) => {
            console.log('Tag! New IT:', data.newIt);
            this.trigger('tagOccurred', data);
        });

        this.socket.on('newIt', (data) => {
            console.log('New IT assigned:', data.newItId);
            this.trigger('newIt', data);
        });

        this.socket.on('gameEnded', (data) => {
            console.log('Game ended! Winner:', data.winner?.name);
            this.trigger('gameEnded', data);
        });

        this.socket.on('durationChanged', (data) => {
            console.log('Duration changed:', data.duration);
            this.trigger('durationChanged', data);
        });

        this.socket.on('returnToLobby', (data) => {
            console.log('Returning to lobby');
            this.trigger('returnToLobby', data);
        });

        this.socket.on('gameState', (data) => {
            this.trigger('gameState', data);
        });

        this.socket.on('chatMessage', (data) => {
            this.trigger('chatMessage', data);
        });
    }

    /**
     * Update connection status UI
     */
    updateConnectionStatus(status) {
        const statusEl = document.getElementById('connection-status');
        const textEl = statusEl.querySelector('.status-text');
        
        statusEl.className = 'connection-status ' + status;
        
        switch (status) {
            case 'connected':
                textEl.textContent = 'Connected';
                break;
            case 'disconnected':
                textEl.textContent = 'Disconnected';
                break;
            case 'error':
                textEl.textContent = 'Connection Error';
                break;
            default:
                textEl.textContent = 'Connecting...';
        }
    }

    /**
     * Register event callback
     */
    on(event, callback) {
        if (!this.callbacks[event]) {
            this.callbacks[event] = [];
        }
        this.callbacks[event].push(callback);
        return this;
    }

    /**
     * Trigger event callbacks
     */
    trigger(event, data) {
        if (this.callbacks[event]) {
            this.callbacks[event].forEach(callback => callback(data));
        }
    }

    /**
     * Create a new room
     */
    createRoom(playerName) {
        this.socket.emit('createRoom', { playerName });
    }

    /**
     * Join an existing room
     */
    joinRoom(roomCode, playerName) {
        this.socket.emit('joinRoom', { roomCode, playerName });
    }

    /**
     * Leave current room
     */
    leaveRoom() {
        this.socket.emit('leaveRoom');
    }

    /**
     * Start the game (host only)
     */
    startGame() {
        this.socket.emit('startGame');
    }

    /**
     * Send player movement update
     */
    sendMovement(x, y, vx, vy) {
        this.socket.emit('playerMove', { x, y, vx, vy });
    }

    /**
     * Send player input
     */
    sendInput(input) {
        this.socket.emit('playerInput', input);
    }

    /**
     * Send chat message
     */
    sendChatMessage(message) {
        this.socket.emit('chatMessage', { message });
    }

    /**
     * Set game duration
     */
    setDuration(duration) {
        this.socket.emit('setDuration', { duration });
    }

    /**
     * Play again
     */
    playAgain() {
        this.socket.emit('playAgain');
    }

    /**
     * Back to lobby
     */
    backToLobby() {
        this.socket.emit('backToLobby');
    }

    /**
     * Request current game state
     */
    requestGameState() {
        this.socket.emit('requestGameState');
    }

    /**
     * Get current player ID
     */
    getPlayerId() {
        return this.playerId;
    }

    /**
     * Check if connected
     */
    isConnected() {
        return this.connected;
    }
}

// Create global socket manager instance
const socketManager = new SocketManager();
