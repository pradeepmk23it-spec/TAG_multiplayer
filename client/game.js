/**
 * Tag Game - Main Game Logic
 * Handles rendering, input, and game state
 */

class TagGame {
    constructor() {
        // Game state
        this.gameState = 'menu'; // menu, join, lobby, playing
        this.players = new Map();
        this.localPlayer = null;
        this.roomCode = null;
        this.hostId = null;
        this.itPlayerId = null;
        
        // Timer state
        this.gameDuration = 120;
        this.timeRemaining = 120;
        this.gameEndTime = null;

        // Canvas setup
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        
        // Arena dimensions (wider for platformer)
        this.arenaWidth = 1200;
        this.arenaHeight = 600;
        
        // Obstacles/Platforms
        this.obstacles = [];
        this.decorations = [];
        
        // Tag transfer effect
        this.tagEffect = null;
        this.tagCooldownUntil = 0;
        this.collisionEffect = null;
        
        // Physics settings
        this.gravity = 1800; // pixels per second squared (snappier fall)
        this.jumpForce = -550; // negative = upward (higher jump)
        this.groundY = 560; // ground level
        
        // Ladders for vertical movement
        this.ladders = [];
        
        // Teleport portal (spawns mid-match, one-time use only)
        this.portals = [];
        this.teleportEffect = null;
        this.portalUsed = false; // Portal can only be used once
        this.portalActive = false; // Portal spawns mid-match
        this.portalPos1 = null; // Will be set in generateObstacles
        this.portalPos2 = null;
        
        // Input state
        this.keys = {
            up: false,
            down: false,
            left: false,
            right: false
        };

        // Movement settings
        this.basePlayerSpeed = 320; // pixels per second (faster for catching)
        this.playerSpeed = 320;
        this.speedBoostActive = false;
        this.lastUpdateTime = 0;
        this.updateInterval = 1000 / 60; // 60 FPS
        this.networkUpdateInterval = 1000 / 20; // 20 updates per second
        this.lastNetworkUpdate = 0;

        // Initialize
        this.init();
    }

    /**
     * Initialize the game
     */
    init() {
        this.setupCanvas();
        this.setupEventListeners();
        this.setupSocketEvents();
        
        // Connect to server
        socketManager.connect();
        
        // Start game loop
        this.lastUpdateTime = performance.now();
        requestAnimationFrame((time) => this.gameLoop(time));
    }

    /**
     * Set up canvas dimensions
     */
    setupCanvas() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    /**
     * Resize canvas to fit screen
     */
    resizeCanvas() {
        const maxWidth = window.innerWidth - 40;
        const maxHeight = window.innerHeight - 140;
        
        const scale = Math.min(maxWidth / this.arenaWidth, maxHeight / this.arenaHeight);
        
        this.canvas.width = this.arenaWidth * scale;
        this.canvas.height = this.arenaHeight * scale;
        this.scale = scale;
    }

    /**
     * Set up UI event listeners
     */
    setupEventListeners() {
        // Menu buttons
        document.getElementById('create-room-btn').addEventListener('click', () => this.createRoom());
        document.getElementById('join-room-btn').addEventListener('click', () => this.showJoinScreen());
        
        // Join screen
        document.getElementById('confirm-join-btn').addEventListener('click', () => this.joinRoom());
        document.getElementById('back-to-menu-btn').addEventListener('click', () => this.showScreen('menu'));
        document.getElementById('room-code-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.joinRoom();
        });

        // Lobby
        document.getElementById('start-game-btn').addEventListener('click', () => this.startGame());
        document.getElementById('leave-room-btn').addEventListener('click', () => this.leaveRoom());
        document.getElementById('copy-code-btn').addEventListener('click', () => this.copyRoomCode());

        // Game
        document.getElementById('leave-game-btn').addEventListener('click', () => this.leaveRoom());

        // Timer settings
        document.querySelectorAll('.timer-btn').forEach(btn => {
            btn.addEventListener('click', () => this.selectDuration(parseInt(btn.dataset.time)));
        });
        
        document.getElementById('set-custom-time').addEventListener('click', () => this.setCustomDuration());
        document.getElementById('custom-time').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.setCustomDuration();
        });

        // Game over buttons
        document.getElementById('play-again-btn').addEventListener('click', () => this.playAgain());
        document.getElementById('back-to-lobby-btn').addEventListener('click', () => this.backToLobby());

        // Keyboard input
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));

        // Mobile controls
        this.setupMobileControls();

        // Enter key for name input
        document.getElementById('player-name').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('create-room-btn').click();
            }
        });
    }

    /**
     * Set up mobile D-pad controls
     */
    setupMobileControls() {
        const buttons = document.querySelectorAll('.dpad-btn');
        
        buttons.forEach(btn => {
            const direction = btn.dataset.direction;
            
            // Touch events
            btn.addEventListener('touchstart', (e) => {
                e.preventDefault();
                this.keys[direction] = true;
            });
            
            btn.addEventListener('touchend', (e) => {
                e.preventDefault();
                this.keys[direction] = false;
            });

            // Mouse events for testing
            btn.addEventListener('mousedown', () => {
                this.keys[direction] = true;
            });
            
            btn.addEventListener('mouseup', () => {
                this.keys[direction] = false;
            });
            
            btn.addEventListener('mouseleave', () => {
                this.keys[direction] = false;
            });
        });
    }

    /**
     * Set up socket event handlers
     */
    setupSocketEvents() {
        socketManager.on('connected', () => {
            console.log('Game connected to server');
        });

        socketManager.on('roomCreated', (data) => {
            this.handleRoomCreated(data);
        });

        socketManager.on('roomJoined', (data) => {
            this.handleRoomJoined(data);
        });

        socketManager.on('joinError', (data) => {
            document.getElementById('join-error').textContent = data.error;
        });

        socketManager.on('playerJoined', (data) => {
            this.handlePlayerJoined(data);
        });

        socketManager.on('playerLeft', (data) => {
            this.handlePlayerLeft(data);
        });

        socketManager.on('leftRoom', () => {
            this.handleLeftRoom();
        });

        socketManager.on('gameStarted', (data) => {
            this.handleGameStarted(data);
        });

        socketManager.on('playerMoved', (data) => {
            this.handlePlayerMoved(data);
        });

        socketManager.on('gameSync', (data) => {
            this.handleGameSync(data);
        });

        socketManager.on('tagOccurred', (data) => {
            this.handleTagOccurred(data);
        });

        socketManager.on('newIt', (data) => {
            this.handleNewIt(data);
        });

        socketManager.on('gameEnded', (data) => {
            this.handleGameEnded(data);
        });

        socketManager.on('durationChanged', (data) => {
            this.handleDurationChanged(data);
        });

        socketManager.on('returnToLobby', (data) => {
            this.handleReturnToLobby(data);
        });

        socketManager.on('gameError', (data) => {
            alert(data.error);
        });
    }

    /**
     * Handle key down events
     */
    handleKeyDown(e) {
        if (this.gameState !== 'playing' && this.gameState !== 'game') return;
        
        switch (e.key) {
            case 'ArrowUp':
            case 'w':
            case 'W':
                this.keys.up = true;
                // Trigger jump if on ground (but not on ladder - ladder uses up to climb)
                if (this.localPlayer && this.localPlayer.onGround && !this.localPlayer.onLadder) {
                    this.localPlayer.vy = this.jumpForce;
                    this.localPlayer.onGround = false;
                }
                e.preventDefault();
                break;
            case 'ArrowDown':
            case 's':
            case 'S':
                this.keys.down = true;
                e.preventDefault();
                break;
            case 'ArrowLeft':
            case 'a':
            case 'A':
                this.keys.left = true;
                e.preventDefault();
                break;
            case 'ArrowRight':
            case 'd':
            case 'D':
                this.keys.right = true;
                e.preventDefault();
                break;
            case ' ': // Spacebar to jump even on ladder
                if (this.localPlayer && (this.localPlayer.onGround || this.localPlayer.onLadder)) {
                    this.localPlayer.vy = this.jumpForce;
                    this.localPlayer.onGround = false;
                }
                e.preventDefault();
                break;
        }
    }

    /**
     * Handle key up events
     */
    handleKeyUp(e) {
        switch (e.key) {
            case 'ArrowUp':
            case 'w':
            case 'W':
                this.keys.up = false;
                break;
            case 'ArrowDown':
            case 's':
            case 'S':
                this.keys.down = false;
                break;
            case 'ArrowLeft':
            case 'a':
            case 'A':
                this.keys.left = false;
                break;
            case 'ArrowRight':
            case 'd':
            case 'D':
                this.keys.right = false;
                break;
        }
    }

    /**
     * Get player name from input
     */
    getPlayerName() {
        const nameInput = document.getElementById('player-name');
        return nameInput.value.trim() || `Player${Math.floor(Math.random() * 1000)}`;
    }

    /**
     * Create a new room
     */
    createRoom() {
        const playerName = this.getPlayerName();
        socketManager.createRoom(playerName);
    }

    /**
     * Show join screen
     */
    showJoinScreen() {
        document.getElementById('join-error').textContent = '';
        document.getElementById('room-code-input').value = '';
        this.showScreen('join');
    }

    /**
     * Join an existing room
     */
    joinRoom() {
        const roomCode = document.getElementById('room-code-input').value.trim().toUpperCase();
        const playerName = this.getPlayerName();
        
        if (!roomCode || roomCode.length !== 6) {
            document.getElementById('join-error').textContent = 'Please enter a valid 6-character room code';
            return;
        }
        
        document.getElementById('join-error').textContent = '';
        socketManager.joinRoom(roomCode, playerName);
    }

    /**
     * Leave current room
     */
    leaveRoom() {
        socketManager.leaveRoom();
    }

    /**
     * Start the game
     */
    startGame() {
        socketManager.startGame();
    }

    /**
     * Copy room code to clipboard
     */
    copyRoomCode() {
        if (this.roomCode) {
            navigator.clipboard.writeText(this.roomCode).then(() => {
                const btn = document.getElementById('copy-code-btn');
                btn.textContent = '✓ Copied!';
                setTimeout(() => {
                    btn.textContent = '📋 Copy';
                }, 2000);
            });
        }
    }

    /**
     * Select a preset duration
     */
    selectDuration(seconds) {
        this.gameDuration = seconds;
        
        // Update UI
        document.querySelectorAll('.timer-btn').forEach(btn => {
            btn.classList.remove('active');
            if (parseInt(btn.dataset.time) === seconds) {
                btn.classList.add('active');
            }
        });
        
        document.getElementById('selected-duration').textContent = seconds;
        document.getElementById('custom-time').value = '';
        
        // Send to server
        socketManager.setDuration(seconds);
    }

    /**
     * Set custom duration
     */
    setCustomDuration() {
        const input = document.getElementById('custom-time');
        const seconds = parseInt(input.value);
        
        if (isNaN(seconds) || seconds < 10 || seconds > 600) {
            input.style.borderColor = '#e74c3c';
            setTimeout(() => {
                input.style.borderColor = '';
            }, 2000);
            return;
        }
        
        this.gameDuration = seconds;
        
        // Clear active state from preset buttons
        document.querySelectorAll('.timer-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        document.getElementById('selected-duration').textContent = seconds;
        
        // Send to server
        socketManager.setDuration(seconds);
    }

    /**
     * Play again
     */
    playAgain() {
        if (this.hostId === socketManager.getPlayerId()) {
            socketManager.playAgain();
        }
    }

    /**
     * Back to lobby
     */
    backToLobby() {
        if (this.hostId === socketManager.getPlayerId()) {
            socketManager.backToLobby();
        }
    }

    /**
     * Show a specific screen
     */
    showScreen(screenName) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        document.getElementById(`${screenName}-screen`).classList.add('active');
        this.gameState = screenName;
    }

    /**
     * Handle room created event
     */
    handleRoomCreated(data) {
        this.roomCode = data.roomCode;
        this.hostId = data.room.hostId;
        this.localPlayer = data.player;
        
        this.updatePlayersFromArray(data.room.players);
        this.updateLobbyUI();
        this.showScreen('lobby');
    }

    /**
     * Handle room joined event
     */
    handleRoomJoined(data) {
        this.roomCode = data.roomCode;
        this.hostId = data.room.hostId;
        this.localPlayer = data.player;
        
        this.updatePlayersFromArray(data.room.players);
        this.updateLobbyUI();
        this.showScreen('lobby');
    }

    /**
     * Handle player joined event
     */
    handlePlayerJoined(data) {
        this.updatePlayersFromArray(data.players);
        this.updateLobbyUI();
    }

    /**
     * Handle player left event
     */
    handlePlayerLeft(data) {
        this.players.delete(data.playerId);
        this.hostId = data.newHostId;
        this.updatePlayersFromArray(data.players);
        this.updateLobbyUI();
    }

    /**
     * Handle left room event
     */
    handleLeftRoom() {
        this.players.clear();
        this.localPlayer = null;
        this.roomCode = null;
        this.hostId = null;
        this.itPlayerId = null;
        this.showScreen('menu');
    }

    /**
     * Handle game started event
     */
    handleGameStarted(data) {
        this.updatePlayersFromArray(data.room.players);
        this.itPlayerId = data.itPlayerId;
        this.arenaWidth = data.room.arenaWidth;
        this.arenaHeight = data.room.arenaHeight;
        this.gameDuration = data.duration || 120;
        this.timeRemaining = this.gameDuration;
        this.gameEndTime = data.endTime;
        
        // Generate obstacles for this game
        this.generateObstacles();
        
        // Find local player in updated state
        this.localPlayer = this.players.get(socketManager.getPlayerId());
        
        // Hide game over overlay
        document.getElementById('game-over-overlay').classList.add('hidden');
        
        this.showScreen('game');
        this.updateGameHUD();
        this.updateTimerDisplay();
        this.showTagNotification();
        this.resizeCanvas();
    }

    /**
     * Generate puzzle-style platforms with ladders
     */
    generateObstacles() {
        this.obstacles = [];
        this.decorations = [];
        this.ladders = [];
        
        // === PUZZLE PLATFORM LAYOUT ===
        // 4 levels: Ground (560), Level 1 (440), Level 2 (300), Level 3 (160)
        
        const platformConfigs = [
            // === LEVEL 3 (TOP) - y: 160 ===
            { x: 100, y: 160, width: 200, height: 15 },
            { x: 450, y: 160, width: 300, height: 15 },  // Center platform
            { x: 900, y: 160, width: 200, height: 15 },
            
            // === LEVEL 2 (UPPER MIDDLE) - y: 300 ===
            { x: 0, y: 300, width: 180, height: 15 },    // Left edge
            { x: 280, y: 300, width: 250, height: 15 },  // Left-center
            { x: 630, y: 300, width: 250, height: 15 },  // Right-center
            { x: 1020, y: 300, width: 180, height: 15 }, // Right edge
            
            // === LEVEL 1 (LOWER MIDDLE) - y: 440 ===
            { x: 80, y: 440, width: 220, height: 15 },
            { x: 400, y: 440, width: 180, height: 15 },  // Gap for ladder
            { x: 680, y: 440, width: 180, height: 15 },
            { x: 960, y: 440, width: 180, height: 15 },
        ];
        
        platformConfigs.forEach(p => {
            this.obstacles.push({
                type: 'platform',
                x: p.x,
                y: p.y,
                width: p.width,
                height: p.height,
                color: '#8B4513' // Brown wood color
            });
        });
        
        // === LADDERS (for climbing between levels) ===
        const ladderConfigs = [
            // Left side ladders
            { x: 150, y: 300, height: 140 },   // L2 to L1
            { x: 150, y: 440, height: 120 },   // L1 to Ground
            { x: 200, y: 160, height: 140 },   // L3 to L2
            
            // Center ladders
            { x: 550, y: 160, height: 140 },   // L3 to L2
            { x: 500, y: 300, height: 140 },   // L2 to L1 (left gap)
            { x: 750, y: 300, height: 140 },   // L2 to L1 (right gap)
            { x: 600, y: 440, height: 120 },   // L1 to Ground (center)
            
            // Right side ladders
            { x: 1000, y: 300, height: 140 },  // L2 to L1
            { x: 1050, y: 440, height: 120 },  // L1 to Ground
            { x: 1000, y: 160, height: 140 },  // L3 to L2
        ];
        
        ladderConfigs.forEach(l => {
            this.ladders.push({
                x: l.x,
                y: l.y,
                width: 30,
                height: l.height
            });
        });
        
        // === TELEPORT PORTAL (appears mid-match, can only be used once) ===
        this.portals = [];
        this.portalUsed = false;
        this.portalActive = false;
        
        // Portal positions will be set when it spawns mid-game
        // Random positions for the single portal pair (far apart)
        this.portalPos1 = {
            x: 50 + Math.random() * 200,
            y: 150 + Math.random() * 350
        };
        this.portalPos2 = {
            x: this.arenaWidth - 50 - Math.random() * 200,
            y: 150 + Math.random() * 350
        };
        
        // Add decorative elements
        this.decorations = [
            // Trees
            { type: 'tree', x: 90, y: this.groundY - 96, size: 120 },
            { type: 'tree', x: 1120, y: this.groundY - 112, size: 140 },
            { type: 'tree', x: 340, y: this.groundY - 88, size: 110 },

            // Bushes
            { type: 'bush', x: 220, y: this.groundY - 10, size: 36 },
            { type: 'bush', x: 520, y: this.groundY - 12, size: 40 },
            { type: 'bush', x: 780, y: this.groundY - 10, size: 34 },
            { type: 'bush', x: 980, y: this.groundY - 14, size: 42 },

            // Signs
            { type: 'sign', x: 60, y: 540, text: '⬆️' },
            { type: 'sign', x: 560, y: 540, text: '⬆️' },
            { type: 'sign', x: 1020, y: 540, text: '⬆️' },
        ];
    }

    /**
     * Check if player collides with an obstacle
     */
    checkPlayerObstacleCollision(player, obstacle) {
        const radius = player.radius || 20;
        
        // Find the closest point on the rectangle to the circle
        const closestX = Math.max(obstacle.x, Math.min(player.x, obstacle.x + obstacle.width));
        const closestY = Math.max(obstacle.y, Math.min(player.y, obstacle.y + obstacle.height));
        
        // Calculate the distance between the circle's center and this closest point
        const distanceX = player.x - closestX;
        const distanceY = player.y - closestY;
        const distanceSquared = (distanceX * distanceX) + (distanceY * distanceY);
        
        return distanceSquared < (radius * radius);
    }

    /**
     * Resolve collision between player and obstacle
     */
    resolveCollision(player, obstacle, oldX, oldY) {
        const radius = player.radius || 20;
        
        // Find the closest point on the rectangle
        const closestX = Math.max(obstacle.x, Math.min(player.x, obstacle.x + obstacle.width));
        const closestY = Math.max(obstacle.y, Math.min(player.y, obstacle.y + obstacle.height));
        
        // Calculate distance and direction to push
        const dx = player.x - closestX;
        const dy = player.y - closestY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance === 0) {
            // Player is exactly on edge, use old position
            player.x = oldX;
            player.y = oldY;
            return;
        }
        
        // Push player out by the overlap amount
        const overlap = radius - distance;
        if (overlap > 0) {
            player.x += (dx / distance) * overlap;
            player.y += (dy / distance) * overlap;
        }
    }

    /**
     * Handle player moved event
     */
    handlePlayerMoved(data) {
        const player = this.players.get(data.playerId);
        if (player && data.playerId !== socketManager.getPlayerId()) {
            // Interpolate position for smoother movement
            player.targetX = data.x;
            player.targetY = data.y;
            player.vx = data.vx;
            player.vy = data.vy;
        }
    }

    /**
     * Handle game sync event
     */
    handleGameSync(data) {
        // Update all players from server state
        data.players.forEach(serverPlayer => {
            const player = this.players.get(serverPlayer.id);
            if (player) {
                if (serverPlayer.id !== socketManager.getPlayerId()) {
                    // For remote players, set target for interpolation
                    player.targetX = serverPlayer.x;
                    player.targetY = serverPlayer.y;
                }
                player.isIt = serverPlayer.isIt;
            }
        });
        
        this.itPlayerId = data.itPlayerId;
        
        // Update timer
        if (data.timeRemaining !== undefined) {
            this.timeRemaining = data.timeRemaining;
            this.updateTimerDisplay();
        }
        
        this.updateGameHUD();
    }

    /**
     * Handle tag occurred event
     */
    handleTagOccurred(data) {
        const previousItPlayer = this.players.get(data.previousIt);
        const newItPlayer = this.players.get(data.newIt);
        
        // Create smooth collision/bump effect at the point of contact
        if (previousItPlayer && newItPlayer) {
            // Calculate collision point (midpoint between players)
            const collisionX = (previousItPlayer.x + newItPlayer.x) / 2;
            const collisionY = (previousItPlayer.y + newItPlayer.y) / 2;
            
            // Create collision burst effect
            this.collisionEffect = {
                x: collisionX,
                y: collisionY,
                startTime: performance.now(),
                duration: 400
            };
            
            // Teleport the OLD IT player (who just tagged) to server-provided location
            if (data.teleportedPlayer && data.teleportX !== undefined && data.teleportY !== undefined) {
                // Show teleport effect for the player who got teleported
                this.teleportEffect = {
                    fromX: collisionX,
                    fromY: collisionY,
                    toX: data.teleportX,
                    toY: data.teleportY,
                    color: '#00FF00',
                    startTime: performance.now(),
                    duration: 300
                };
                
                // If I was the one who tagged someone, update my local position
                if (data.teleportedPlayer === socketManager.getPlayerId()) {
                    this.localPlayer.x = data.teleportX;
                    this.localPlayer.y = data.teleportY;
                    this.localPlayer.vy = 0;
                }
                
                // Update the teleported player's position in our player map
                if (previousItPlayer) {
                    previousItPlayer.x = data.teleportX;
                    previousItPlayer.y = data.teleportY;
                }
            }
            // The new IT player (who got tagged) stays where they are - no teleport for them
        }
        
        this.itPlayerId = data.newIt;
        this.updatePlayersFromArray(data.players);
        this.updateGameHUD();
    }

    /**
     * Handle new IT assignment
     */
    handleNewIt(data) {
        this.itPlayerId = data.newItId;
        this.updatePlayersFromArray(data.players);
        this.updateGameHUD();
    }

    /**
     * Handle game ended
     */
    handleGameEnded(data) {
        this.gameState = 'ended';
        
        // Show game over overlay
        const overlay = document.getElementById('game-over-overlay');
        overlay.classList.remove('hidden');
        
        // Display scores
        const scoresList = document.getElementById('final-scores');
        scoresList.innerHTML = '';
        
        data.scores.forEach((score, index) => {
            const li = document.createElement('li');
            
            const rank = document.createElement('span');
            rank.className = 'rank';
            rank.textContent = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
            
            const name = document.createElement('span');
            name.className = 'player-score-name';
            name.textContent = score.name;
            if (score.playerId === socketManager.getPlayerId()) {
                name.textContent += ' (You)';
            }
            
            const scoreVal = document.createElement('span');
            scoreVal.className = 'score';
            scoreVal.textContent = `${score.timeNotIt}s safe`;
            
            li.appendChild(rank);
            li.appendChild(name);
            li.appendChild(scoreVal);
            scoresList.appendChild(li);
        });
        
        // Display winner
        const winnerText = document.getElementById('winner-text');
        if (data.winner) {
            const isWinner = data.winner.playerId === socketManager.getPlayerId();
            winnerText.textContent = isWinner 
                ? '🎉 You won!' 
                : `🏆 Winner: ${data.winner.name}`;
            winnerText.style.color = isWinner ? '#ffd700' : '#27ae60';
        }
        
        // Show/hide host buttons
        const isHost = this.hostId === socketManager.getPlayerId();
        document.getElementById('play-again-btn').style.display = isHost ? 'flex' : 'none';
        document.getElementById('back-to-lobby-btn').style.display = isHost ? 'flex' : 'none';
        
        if (!isHost) {
            const waitMsg = document.createElement('p');
            waitMsg.textContent = 'Waiting for host...';
            waitMsg.className = 'status-message';
            waitMsg.id = 'wait-msg';
            document.querySelector('.game-over-content .button-group').appendChild(waitMsg);
        }
    }

    /**
     * Handle duration changed
     */
    handleDurationChanged(data) {
        this.gameDuration = data.duration;
        document.getElementById('selected-duration').textContent = data.duration;
        
        // Update button states
        document.querySelectorAll('.timer-btn').forEach(btn => {
            btn.classList.remove('active');
            if (parseInt(btn.dataset.time) === data.duration) {
                btn.classList.add('active');
            }
        });
    }

    /**
     * Handle return to lobby
     */
    handleReturnToLobby(data) {
        document.getElementById('game-over-overlay').classList.add('hidden');
        const waitMsg = document.getElementById('wait-msg');
        if (waitMsg) waitMsg.remove();
        
        this.updatePlayersFromArray(data.room.players);
        this.updateLobbyUI();
        this.showScreen('lobby');
    }

    /**
     * Update players map from array
     */
    updatePlayersFromArray(playersArray) {
        playersArray.forEach(player => {
            const existingPlayer = this.players.get(player.id);
            if (existingPlayer) {
                // Update existing player but keep interpolation targets
                Object.assign(existingPlayer, player);
                if (player.id !== socketManager.getPlayerId()) {
                    existingPlayer.targetX = player.x;
                    existingPlayer.targetY = player.y;
                }
            } else {
                // Add new player with target positions
                player.targetX = player.x;
                player.targetY = player.y;
                this.players.set(player.id, player);
            }
            
            // Update local player reference
            if (player.id === socketManager.getPlayerId()) {
                this.localPlayer = this.players.get(player.id);
            }
        });
    }

    /**
     * Update lobby UI
     */
    updateLobbyUI() {
        document.getElementById('lobby-room-code').textContent = this.roomCode;
        document.getElementById('player-count').textContent = this.players.size;
        
        const playersList = document.getElementById('lobby-players');
        playersList.innerHTML = '';
        
        this.players.forEach(player => {
            const li = document.createElement('li');
            
            const nameDiv = document.createElement('div');
            nameDiv.className = 'player-name';
            
            const colorSpan = document.createElement('span');
            colorSpan.className = 'player-color';
            colorSpan.style.backgroundColor = player.color;
            
            const nameSpan = document.createElement('span');
            nameSpan.textContent = player.name;
            
            nameDiv.appendChild(colorSpan);
            nameDiv.appendChild(nameSpan);
            
            const badgesDiv = document.createElement('div');
            
            if (player.id === this.hostId) {
                const hostBadge = document.createElement('span');
                hostBadge.className = 'host-badge';
                hostBadge.textContent = 'HOST';
                badgesDiv.appendChild(hostBadge);
            }
            
            if (player.id === socketManager.getPlayerId()) {
                const youBadge = document.createElement('span');
                youBadge.className = 'you-badge';
                youBadge.textContent = 'YOU';
                badgesDiv.appendChild(youBadge);
            }
            
            li.appendChild(nameDiv);
            li.appendChild(badgesDiv);
            playersList.appendChild(li);
        });

        // Update start button
        const startBtn = document.getElementById('start-game-btn');
        const isHost = this.hostId === socketManager.getPlayerId();
        startBtn.disabled = !isHost || this.players.size < 2;
        
        // Show/hide timer settings for host only
        const timerSettings = document.getElementById('timer-settings');
        if (timerSettings) {
            timerSettings.style.display = isHost ? 'block' : 'none';
        }
        
        if (!isHost) {
            startBtn.textContent = 'Waiting for host...';
        } else if (this.players.size < 2) {
            startBtn.textContent = 'Need 2+ players';
        } else {
            startBtn.textContent = 'Start Game';
        }

        // Update status message
        const status = document.getElementById('lobby-status');
        if (this.players.size < 2) {
            status.textContent = 'Waiting for more players to join...';
        } else if (!isHost) {
            status.textContent = 'Waiting for host to start the game...';
        } else {
            status.textContent = 'Ready to start!';
        }
    }

    /**
     * Update game HUD
     */
    updateGameHUD() {
        document.getElementById('hud-room-code').textContent = this.roomCode;
        document.getElementById('hud-player-count').textContent = this.players.size;
        
        const itIndicator = document.getElementById('it-indicator');
        const itStatus = document.getElementById('it-status');
        
        const isLocalPlayerIt = this.itPlayerId === socketManager.getPlayerId();
        
        if (isLocalPlayerIt) {
            itIndicator.className = 'it-indicator';
            itStatus.textContent = "🏃 YOU'RE IT! Chase others!";
        } else {
            itIndicator.className = 'it-indicator not-it';
            const itPlayer = this.players.get(this.itPlayerId);
            itStatus.textContent = `🏃 ${itPlayer?.name || 'Someone'} is IT! Run!`;
        }
    }

    /**
     * Update timer display
     */
    updateTimerDisplay() {
        const timerEl = document.getElementById('game-timer');
        const minutes = Math.floor(this.timeRemaining / 60);
        const seconds = this.timeRemaining % 60;
        timerEl.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        
        // Add visual warnings
        const timerDisplay = timerEl.parentElement;
        if (this.timeRemaining <= 10) {
            timerDisplay.className = 'timer-display critical';
        } else if (this.timeRemaining <= 30) {
            timerDisplay.className = 'timer-display warning';
        } else {
            timerDisplay.className = 'timer-display';
        }
    }

    /**
     * Show tag notification
     */
    showTagNotification() {
        const notification = document.getElementById('tag-notification');
        const message = document.getElementById('tag-message');
        
        const isLocalPlayerIt = this.itPlayerId === socketManager.getPlayerId();
        
        if (isLocalPlayerIt) {
            notification.className = 'notification you-it';
            message.textContent = "🏷️ YOU'RE IT!";
        } else {
            notification.className = 'notification safe';
            const itPlayer = this.players.get(this.itPlayerId);
            message.textContent = `${itPlayer?.name || 'Someone'} is now IT!`;
        }
        
        // Show notification
        notification.classList.remove('hidden');
        
        // Hide after 2 seconds
        setTimeout(() => {
            notification.classList.add('hidden');
        }, 2000);
    }

    /**
     * Main game loop
     */
    gameLoop(currentTime) {
        const deltaTime = (currentTime - this.lastUpdateTime) / 1000;
        this.lastUpdateTime = currentTime;

        if (this.gameState === 'playing' || this.gameState === 'game') {
            this.update(deltaTime, currentTime);
            this.render();
        }

        requestAnimationFrame((time) => this.gameLoop(time));
    }

    /**
     * Update game state
     */
    update(deltaTime, currentTime) {
        if (!this.localPlayer) return;

        // Speed boost in final 10 seconds!
        if (this.timeRemaining <= 10 && this.timeRemaining > 0) {
            this.playerSpeed = this.basePlayerSpeed * 1.5; // 50% faster
            this.speedBoostActive = true;
        } else {
            this.playerSpeed = this.basePlayerSpeed;
            this.speedBoostActive = false;
        }

        // Initialize physics properties if not set
        if (this.localPlayer.vy === undefined) this.localPlayer.vy = 0;
        if (this.localPlayer.onGround === undefined) this.localPlayer.onGround = false;
        if (this.localPlayer.facingRight === undefined) this.localPlayer.facingRight = true;
        if (this.localPlayer.onLadder === undefined) this.localPlayer.onLadder = false;

        // Player dimensions (smaller character for dodging)
        const playerWidth = 20;
        const playerHeight = 35;

        // Check if on a ladder
        this.localPlayer.onLadder = this.isOnLadder(this.localPlayer, playerWidth, playerHeight);

        // Calculate horizontal velocity from input
        let vx = 0;
        let vy = this.localPlayer.vy;

        if (this.keys.left) {
            vx = -1;
            this.localPlayer.facingRight = false;
        }
        if (this.keys.right) {
            vx = 1;
            this.localPlayer.facingRight = true;
        }

        // Apply horizontal speed
        vx *= this.playerSpeed;

        // Ladder climbing (up/down on ladder)
        if (this.localPlayer.onLadder) {
            // On ladder - can climb up and down
            if (this.keys.up) {
                vy = -280; // Climb up speed
            } else if (this.keys.down) {
                vy = 280; // Climb down speed
            } else {
                vy = 0; // Stay in place on ladder
            }
            this.localPlayer.vy = vy;
        } else {
            // Not on ladder - apply gravity
            this.localPlayer.vy += this.gravity * deltaTime;
            
            // Cap falling speed
            if (this.localPlayer.vy > 800) {
                this.localPlayer.vy = 800;
            }
        }

        // Store old position for collision resolution
        const oldX = this.localPlayer.x;
        const oldY = this.localPlayer.y;

        // Update position
        this.localPlayer.x += vx * deltaTime;
        this.localPlayer.y += this.localPlayer.vy * deltaTime;
        this.localPlayer.vx = vx;

        // Check ground collision
        if (this.localPlayer.y + playerHeight / 2 >= this.groundY) {
            this.localPlayer.y = this.groundY - playerHeight / 2;
            this.localPlayer.vy = 0;
            this.localPlayer.onGround = true;
        } else {
            this.localPlayer.onGround = false;
        }

        // Check collision with platforms
        this.obstacles.forEach(obstacle => {
            if (this.checkPlayerPlatformCollision(this.localPlayer, obstacle, playerWidth, playerHeight)) {
                // Landing on top of platform
                if (oldY + playerHeight / 2 <= obstacle.y + 5 && this.localPlayer.vy >= 0) {
                    this.localPlayer.y = obstacle.y - playerHeight / 2;
                    this.localPlayer.vy = 0;
                    this.localPlayer.onGround = true;
                }
                // Hitting from below (only if not on ladder)
                else if (!this.localPlayer.onLadder && oldY - playerHeight / 2 >= obstacle.y + obstacle.height && this.localPlayer.vy < 0) {
                    this.localPlayer.y = obstacle.y + obstacle.height + playerHeight / 2;
                    this.localPlayer.vy = 0;
                }
                // Hitting from sides (only if not on ladder)
                else if (!this.localPlayer.onLadder) {
                    this.localPlayer.x = oldX;
                }
            }
        });

        // Clamp to arena bounds
        this.localPlayer.x = Math.max(playerWidth / 2, Math.min(this.arenaWidth - playerWidth / 2, this.localPlayer.x));
        this.localPlayer.y = Math.max(playerHeight / 2, Math.min(this.groundY - playerHeight / 2, this.localPlayer.y));

        // Check teleport portal collision
        this.checkPortalTeleport(currentTime);

        // Interpolate remote players
        this.players.forEach((player, id) => {
            if (id !== socketManager.getPlayerId() && player.targetX !== undefined) {
                const interpolationSpeed = 15 * deltaTime;
                player.x += (player.targetX - player.x) * interpolationSpeed;
                player.y += (player.targetY - player.y) * interpolationSpeed;
            }
        });

        // Send position update to server
        if (currentTime - this.lastNetworkUpdate > this.networkUpdateInterval) {
            socketManager.sendMovement(
                this.localPlayer.x,
                this.localPlayer.y,
                this.localPlayer.vx,
                this.localPlayer.vy
            );
            this.lastNetworkUpdate = currentTime;
        }
    }

    /**
     * Check if player is touching a portal and teleport them
     */
    checkPortalTeleport(currentTime) {
        if (!this.localPlayer) return;
        
        // Check if portal should spawn (at half time)
        const halfTime = this.gameDuration / 2;
        if (!this.portalActive && !this.portalUsed && this.timeRemaining <= halfTime && this.timeRemaining > 0) {
            // Spawn the portal!
            this.portalActive = true;
            const portalColor = '#00BFFF';
            
            this.portals = [
                {
                    id: 'P1',
                    x: this.portalPos1.x,
                    y: this.portalPos1.y,
                    linkedTo: 'P2',
                    color: portalColor
                },
                {
                    id: 'P2',
                    x: this.portalPos2.x,
                    y: this.portalPos2.y,
                    linkedTo: 'P1',
                    color: portalColor
                }
            ];
        }
        
        // Don't check if portal not active or already used
        if (!this.portalActive || this.portalUsed || !this.portals || this.portals.length === 0) return;
        
        const playerWidth = 20;
        const playerHeight = 35;
        const portalRadius = 15; // Smaller portal hitbox
        
        for (const portal of this.portals) {
            // Check if player overlaps with portal
            const dx = this.localPlayer.x - portal.x;
            const dy = this.localPlayer.y - portal.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < portalRadius + playerWidth / 2) {
                // Find linked portal
                const linkedPortal = this.portals.find(p => p.id === portal.linkedTo);
                if (linkedPortal) {
                    // Teleport!
                    this.localPlayer.x = linkedPortal.x;
                    this.localPlayer.y = linkedPortal.y;
                    this.localPlayer.vy = 0; // Reset vertical velocity
                    
                    // Mark portal as used - disappears!
                    this.portalUsed = true;
                    this.portalActive = false;
                    this.portals = [];
                    
                    // Create teleport effect
                    this.teleportEffect = {
                        fromX: portal.x,
                        fromY: portal.y,
                        toX: linkedPortal.x,
                        toY: linkedPortal.y,
                        color: portal.color,
                        startTime: currentTime,
                        duration: 300
                    };
                    
                    break;
                }
            }
        }
    }

    /**
     * Check player-platform collision
     */
    checkPlayerPlatformCollision(player, platform, playerWidth, playerHeight) {
        return player.x - playerWidth / 2 < platform.x + platform.width &&
               player.x + playerWidth / 2 > platform.x &&
               player.y - playerHeight / 2 < platform.y + platform.height &&
               player.y + playerHeight / 2 > platform.y;
    }

    /**
     * Check if player is on a ladder
     */
    isOnLadder(player, playerWidth, playerHeight) {
        if (!this.ladders) return false;
        
        for (const ladder of this.ladders) {
            // Check if player center overlaps with ladder (use smaller hitbox)
            const playerCenterX = player.x;
            const playerBottom = player.y + playerHeight / 2;
            const playerTop = player.y - playerHeight / 2;
            
            // More generous ladder detection for smaller character
            if (playerCenterX > ladder.x - 5 && 
                playerCenterX < ladder.x + ladder.width + 5 &&
                playerBottom > ladder.y && 
                playerTop < ladder.y + ladder.height) {
                return true;
            }
        }
        return false;
    }

    /**
     * Render the game
     */
    render() {
        const ctx = this.ctx;
        const scale = this.scale;

        // Clear canvas with gradient background
        const bgGradient = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        bgGradient.addColorStop(0, '#87CEEB');  // Sky blue
        bgGradient.addColorStop(1, '#98FB98');  // Pale green
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw arena background
        ctx.save();
        ctx.scale(scale, scale);

        // Draw background hills
        this.drawBackgroundHills(ctx);

        // Draw ground base
        this.drawGround(ctx);

        // Draw teleport portals (behind everything)
        this.drawPortals(ctx);

        // Draw ladders (behind platforms)
        this.drawLadders(ctx);

        // Draw decorations (behind players)
        this.drawDecorations(ctx);

        // Draw obstacles/platforms
        this.drawObstacles(ctx);

        // Draw arena border
        ctx.strokeStyle = '#FF69B4';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, this.arenaWidth - 6, this.arenaHeight - 6);

        // Draw all players
        this.players.forEach(player => {
            this.renderPlayer(ctx, player);
        });

        // Draw teleport effect
        this.drawTeleportEffect(ctx);

        // Draw tag transfer effect
        this.drawTagEffect(ctx);

        // Draw cooldown indicator if local player just became IT
        this.drawCooldownIndicator(ctx);

        // Draw speed boost indicator in final seconds
        this.drawSpeedBoostIndicator(ctx);

        ctx.restore();
    }

    /**
     * Draw teleport portals (only when active)
     */
    drawPortals(ctx) {
        // Show "Portal spawns at half time!" message if not yet active
        if (!this.portalActive && !this.portalUsed) {
            const halfTime = this.gameDuration / 2;
            const timeUntilPortal = this.timeRemaining - halfTime;
            
            if (timeUntilPortal > 0 && timeUntilPortal <= 10) {
                // Countdown to portal spawn
                ctx.save();
                ctx.font = 'bold 16px Poppins, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#00BFFF';
                ctx.strokeStyle = '#000000';
                ctx.lineWidth = 2;
                ctx.strokeText(`Portal spawns in ${Math.ceil(timeUntilPortal)}s!`, this.arenaWidth / 2, 70);
                ctx.fillText(`Portal spawns in ${Math.ceil(timeUntilPortal)}s!`, this.arenaWidth / 2, 70);
                ctx.restore();
            }
            return;
        }
        
        // Show "Portal used!" message briefly
        if (this.portalUsed && !this.portals.length) {
            return; // Portal is gone
        }
        
        if (!this.portals || !this.portals.length) return;
        
        const time = performance.now();
        
        this.portals.forEach(portal => {
            const x = portal.x;
            const y = portal.y;
            const radius = 15; // Smaller portal
            
            // Animated rotation
            const rotation = (time / 1000) * 2;
            
            // Pulsing effect to show it's one-time use
            const pulse = 1 + Math.sin(time / 200) * 0.2;
            
            // Outer glow (bigger to make it noticeable)
            const glowGradient = ctx.createRadialGradient(x, y, radius * 0.3, x, y, radius * 2 * pulse);
            glowGradient.addColorStop(0, portal.color);
            glowGradient.addColorStop(0.5, portal.color + '80');
            glowGradient.addColorStop(1, portal.color + '00');
            
            ctx.beginPath();
            ctx.arc(x, y, radius * 2 * pulse, 0, Math.PI * 2);
            ctx.fillStyle = glowGradient;
            ctx.fill();
            
            // Inner swirl effect
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rotation);
            
            // Draw swirl lines
            ctx.strokeStyle = portal.color;
            ctx.lineWidth = 3;
            for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.arc(0, 0, radius * 0.7, i * Math.PI / 2, i * Math.PI / 2 + Math.PI / 3);
                ctx.stroke();
            }
            
            ctx.restore();
            
            // Center bright spot
            const centerGradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.5);
            centerGradient.addColorStop(0, '#ffffff');
            centerGradient.addColorStop(0.5, portal.color);
            centerGradient.addColorStop(1, portal.color + '00');
            
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2);
            ctx.fillStyle = centerGradient;
            ctx.fill();
            
            // Portal ring
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.strokeStyle = portal.color;
            ctx.lineWidth = 3;
            ctx.stroke();
            
            // "ONE USE!" label
            ctx.font = 'bold 10px Poppins, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 2;
            ctx.strokeText('1x USE', x, y + radius + 15);
            ctx.fillText('1x USE', x, y + radius + 15);
        });
    }

    /**
     * Draw teleport effect when player teleports
     */
    drawTeleportEffect(ctx) {
        if (!this.teleportEffect) return;
        
        const now = performance.now();
        const elapsed = now - this.teleportEffect.startTime;
        const progress = Math.min(elapsed / this.teleportEffect.duration, 1);
        
        if (progress >= 1) {
            this.teleportEffect = null;
            return;
        }
        
        const { fromX, fromY, toX, toY, color } = this.teleportEffect;
        
        // Fade out particles at source
        const sourceAlpha = 1 - progress;
        ctx.beginPath();
        ctx.arc(fromX, fromY, 30 * (1 - progress), 0, Math.PI * 2);
        ctx.fillStyle = color + Math.floor(sourceAlpha * 255).toString(16).padStart(2, '0');
        ctx.fill();
        
        // Fade in particles at destination
        const destAlpha = progress;
        ctx.beginPath();
        ctx.arc(toX, toY, 30 * progress, 0, Math.PI * 2);
        ctx.fillStyle = color + Math.floor(destAlpha * 255).toString(16).padStart(2, '0');
        ctx.fill();
        
        // Spark particles
        for (let i = 0; i < 5; i++) {
            const angle = (i / 5) * Math.PI * 2 + progress * Math.PI * 4;
            const sparkX = toX + Math.cos(angle) * 20 * progress;
            const sparkY = toY + Math.sin(angle) * 20 * progress;
            
            ctx.beginPath();
            ctx.arc(sparkX, sparkY, 3, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
        }
    }

    /**
     * Draw tag transfer effect - smooth collision burst
     */
    drawTagEffect(ctx) {
        if (!this.collisionEffect) return;
        
        const now = performance.now();
        const elapsed = now - this.collisionEffect.startTime;
        const progress = Math.min(elapsed / this.collisionEffect.duration, 1);
        
        if (progress >= 1) {
            this.collisionEffect = null;
            return;
        }
        
        const { x, y } = this.collisionEffect;
        
        // Easing for smooth animation
        const easeOutQuad = t => t * (2 - t);
        const easedProgress = easeOutQuad(progress);
        
        ctx.save();
        
        // Expanding collision ring
        const ringRadius = 20 + easedProgress * 50;
        const ringAlpha = 1 - progress;
        
        ctx.beginPath();
        ctx.arc(x, y, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 100, 0, ${ringAlpha})`;
        ctx.lineWidth = 4 * (1 - progress);
        ctx.stroke();
        
        // Second ring (delayed)
        if (progress > 0.1) {
            const ring2Progress = (progress - 0.1) / 0.9;
            const ring2Radius = 20 + easeOutQuad(ring2Progress) * 40;
            ctx.beginPath();
            ctx.arc(x, y, ring2Radius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 50, 50, ${1 - ring2Progress})`;
            ctx.lineWidth = 3 * (1 - ring2Progress);
            ctx.stroke();
        }
        
        // Burst particles flying outward
        const numParticles = 8;
        for (let i = 0; i < numParticles; i++) {
            const angle = (i / numParticles) * Math.PI * 2;
            const particleDistance = easedProgress * 60;
            const px = x + Math.cos(angle) * particleDistance;
            const py = y + Math.sin(angle) * particleDistance;
            const particleSize = 5 * (1 - progress);
            const particleAlpha = 1 - progress;
            
            ctx.beginPath();
            ctx.arc(px, py, particleSize, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 200, 50, ${particleAlpha})`;
            ctx.fill();
        }
        
        // Central flash
        if (progress < 0.3) {
            const flashAlpha = 1 - (progress / 0.3);
            const flashRadius = 25 * (1 - progress / 0.3);
            
            const flashGradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
            flashGradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
            flashGradient.addColorStop(0.5, `rgba(255, 200, 100, ${flashAlpha * 0.7})`);
            flashGradient.addColorStop(1, `rgba(255, 100, 0, 0)`);
            
            ctx.beginPath();
            ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
            ctx.fillStyle = flashGradient;
            ctx.fill();
        }
        
        // "BUMP!" text
        if (progress < 0.6) {
            const textAlpha = 1 - (progress / 0.6);
            const textY = y - 30 - progress * 30;
            
            ctx.font = 'bold 18px Poppins, sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = `rgba(0, 0, 0, ${textAlpha * 0.5})`;
            ctx.lineWidth = 3;
            ctx.strokeText('TAG!', x, textY);
            ctx.fillStyle = `rgba(255, 255, 255, ${textAlpha})`;
            ctx.fillText('TAG!', x, textY);
        }
        
        ctx.restore();
    }

    /**
     * Draw cooldown indicator when player just became IT
     */
    drawCooldownIndicator(ctx) {
        if (!this.localPlayer) return;
        
        const now = performance.now();
        if (now >= this.tagCooldownUntil) return;
        
        const remaining = (this.tagCooldownUntil - now) / 1000;
        const progress = remaining / 1.5; // 1.5 second total cooldown
        
        // Draw cooldown circle around local player
        const player = this.localPlayer;
        const radius = 25;
        
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(player.x, player.y, radius, -Math.PI / 2, -Math.PI / 2 + (1 - progress) * Math.PI * 2);
        ctx.stroke();
        
        // "WAIT" text
        ctx.font = 'bold 10px Poppins, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffff00';
        ctx.fillText('WAIT', player.x, player.y + 35);
        ctx.restore();
    }

    /**
     * Draw speed boost indicator in final seconds
     */
    drawSpeedBoostIndicator(ctx) {
        if (!this.speedBoostActive) return;
        
        // Flashing "SPEED BOOST!" text at top
        const flash = Math.sin(performance.now() / 100) > 0;
        
        ctx.save();
        ctx.font = 'bold 20px Poppins, sans-serif';
        ctx.textAlign = 'center';
        
        if (flash) {
            ctx.fillStyle = '#ff0000';
            ctx.strokeStyle = '#ffffff';
        } else {
            ctx.fillStyle = '#ffff00';
            ctx.strokeStyle = '#ff0000';
        }
        
        ctx.lineWidth = 3;
        ctx.strokeText('⚡ SPEED BOOST! ⚡', this.arenaWidth / 2, 40);
        ctx.fillText('⚡ SPEED BOOST! ⚡', this.arenaWidth / 2, 40);
        
        // Draw speed lines behind players
        this.players.forEach(player => {
            if (Math.abs(player.vx) > 50) {
                const direction = player.vx > 0 ? -1 : 1;
                ctx.strokeStyle = 'rgba(255, 255, 0, 0.5)';
                ctx.lineWidth = 2;
                
                for (let i = 0; i < 3; i++) {
                    ctx.beginPath();
                    ctx.moveTo(player.x + direction * (10 + i * 8), player.y - 10 + i * 10);
                    ctx.lineTo(player.x + direction * (25 + i * 8), player.y - 10 + i * 10);
                    ctx.stroke();
                }
            }
        });
        
        ctx.restore();
    }

    /**
     * Draw ladders
     */
    drawLadders(ctx) {
        if (!this.ladders) return;
        
        this.ladders.forEach(ladder => {
            const x = ladder.x;
            const y = ladder.y;
            const width = ladder.width;
            const height = ladder.height;
            
            // Ladder side rails
            ctx.fillStyle = '#8B4513'; // Brown
            ctx.fillRect(x, y, 5, height);
            ctx.fillRect(x + width - 5, y, 5, height);
            
            // Ladder rungs
            const rungSpacing = 25;
            const numRungs = Math.floor(height / rungSpacing);
            
            ctx.fillStyle = '#A0522D'; // Lighter brown
            for (let i = 0; i < numRungs; i++) {
                const rungY = y + 10 + i * rungSpacing;
                ctx.fillRect(x + 3, rungY, width - 6, 6);
            }
            
            // Highlight
            ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.fillRect(x + 2, y, 2, height);
        });
    }

    /**
     * Render a single player as a character sprite
     */
    renderPlayer(ctx, player) {
        const isLocalPlayer = player.id === socketManager.getPlayerId();
        const isIt = player.id === this.itPlayerId;
        const facingRight = player.facingRight !== false;
        
        // Character dimensions (smaller for dodging)
        const width = 20;
        const height = 35;
        const x = player.x;
        const y = player.y;

        // Colors
        const skinColor = '#FFD5B8';
        const bodyColor = isIt ? '#e74c3c' : (player.color || '#4A90D9');
        const darkBodyColor = isIt ? '#c0392b' : this.darkenColor(bodyColor, 20);
        const shirtColor = isIt ? '#ff6b6b' : this.lightenColor(bodyColor, 20);
        
        ctx.save();
        
        // Flip if facing left
        if (!facingRight) {
            ctx.translate(x, y);
            ctx.scale(-1, 1);
            ctx.translate(-x, -y);
        }

        // Draw glow for IT player
        if (isIt) {
            const gradient = ctx.createRadialGradient(x, y, 10, x, y, 50);
            gradient.addColorStop(0, 'rgba(231, 76, 60, 0.4)');
            gradient.addColorStop(1, 'rgba(231, 76, 60, 0)');
            ctx.beginPath();
            ctx.arc(x, y, 50, 0, Math.PI * 2);
            ctx.fillStyle = gradient;
            ctx.fill();
        }

        // Draw local player indicator
        if (isLocalPlayer) {
            ctx.beginPath();
            ctx.arc(x, y, 35, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // === DRAW CHARACTER ===
        
        // Legs (scaled down)
        const legWidth = 5;
        const legHeight = 10;
        const legY = y + 5;
        
        // Animate legs if moving
        const isMoving = Math.abs(player.vx) > 10;
        const legOffset = isMoving ? Math.sin(Date.now() / 100) * 4 : 0;
        
        // Left leg
        ctx.fillStyle = '#2C3E50'; // Dark pants
        ctx.beginPath();
        ctx.roundRect(x - 6 - legOffset, legY, legWidth, legHeight, 2);
        ctx.fill();
        
        // Right leg
        ctx.beginPath();
        ctx.roundRect(x + 1 + legOffset, legY, legWidth, legHeight, 2);
        ctx.fill();
        
        // Shoes
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(x - 7 - legOffset, legY + legHeight - 3, legWidth + 2, 4);
        ctx.fillRect(x + legOffset, legY + legHeight - 3, legWidth + 2, 4);

        // Body/Torso
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.roundRect(x - 8, y - 10, 16, 18, 3);
        ctx.fill();
        
        // Shirt detail
        ctx.fillStyle = shirtColor;
        ctx.beginPath();
        ctx.roundRect(x - 6, y - 8, 12, 7, 2);
        ctx.fill();

        // Arms
        const armY = y - 5;
        const armWidth = 4;
        const armHeight = 12;
        const armSwing = isMoving ? Math.sin(Date.now() / 100) * 2 : 0;
        
        // Left arm
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.roundRect(x - 11, armY + armSwing, armWidth, armHeight, 2);
        ctx.fill();
        
        // Right arm
        ctx.beginPath();
        ctx.roundRect(x + 7, armY - armSwing, armWidth, armHeight, 2);
        ctx.fill();
        
        // Hands
        ctx.fillStyle = skinColor;
        ctx.beginPath();
        ctx.arc(x - 9, armY + armHeight + armSwing, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + 9, armY + armHeight - armSwing, 3, 0, Math.PI * 2);
        ctx.fill();

        // Head
        const headY = y - 18;
        const headRadius = 9;
        
        // Head shape
        ctx.fillStyle = skinColor;
        ctx.beginPath();
        ctx.arc(x, headY, headRadius, 0, Math.PI * 2);
        ctx.fill();
        
        // Hair
        ctx.fillStyle = '#4a3728';
        ctx.beginPath();
        ctx.arc(x, headY - 2, headRadius, Math.PI, 2 * Math.PI);
        ctx.fill();
        ctx.fillRect(x - headRadius, headY - 3, headRadius * 2, 5);
        
        // Eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(x - 3, headY, 2.5, 3, 0, 0, Math.PI * 2);
        ctx.ellipse(x + 3, headY, 2.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // Pupils
        ctx.fillStyle = '#1a1a1a';
        ctx.beginPath();
        ctx.arc(x - 2.5, headY, 1.2, 0, Math.PI * 2);
        ctx.arc(x + 3.5, headY, 1.2, 0, Math.PI * 2);
        ctx.fill();
        
        // Eyebrows (angry if IT)
        ctx.strokeStyle = '#4a3728';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (isIt) {
            // Angry eyebrows
            ctx.moveTo(x - 5, headY - 4);
            ctx.lineTo(x - 1, headY - 3);
            ctx.moveTo(x + 5, headY - 4);
            ctx.lineTo(x + 1, headY - 3);
        } else {
            // Normal eyebrows
            ctx.moveTo(x - 5, headY - 4);
            ctx.lineTo(x - 1, headY - 4);
            ctx.moveTo(x + 5, headY - 4);
            ctx.lineTo(x + 1, headY - 4);
        }
        ctx.stroke();
        
        // Mouth
        ctx.strokeStyle = '#c0392b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (isIt) {
            // Open mouth (chasing)
            ctx.arc(x, headY + 4, 2.5, 0, Math.PI);
        } else {
            // Smile
            ctx.arc(x, headY + 3, 3, 0.1 * Math.PI, 0.9 * Math.PI);
        }
        ctx.stroke();

        ctx.restore();

        // Draw player name (always upright)
        ctx.font = 'bold 12px Poppins, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        
        // Text shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillText(player.name, x + 1, y - height / 2 - 18);
        
        // Text
        ctx.fillStyle = '#ffffff';
        ctx.fillText(player.name, x, y - height / 2 - 19);

        // Draw IT label
        if (isIt) {
            ctx.font = 'bold 14px Poppins, sans-serif';
            ctx.fillStyle = '#ff0000';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.strokeText('IT!', x, y - height / 2 - 32);
            ctx.fillText('IT!', x, y - height / 2 - 32);
        }
    }

    /**
     * Darken a hex color
     */
    darkenColor(color, percent) {
        const num = parseInt(color.replace('#', ''), 16);
        const amt = Math.round(2.55 * percent);
        const R = (num >> 16) - amt;
        const G = (num >> 8 & 0x00FF) - amt;
        const B = (num & 0x0000FF) - amt;
        
        return '#' + (
            0x1000000 +
            (R > 0 ? (R < 255 ? R : 255) : 0) * 0x10000 +
            (G > 0 ? (G < 255 ? G : 255) : 0) * 0x100 +
            (B > 0 ? (B < 255 ? B : 255) : 0)
        ).toString(16).slice(1);
    }

    /**
     * Lighten a hex color
     */
    lightenColor(color, percent) {
        const num = parseInt(color.replace('#', ''), 16);
        const amt = Math.round(2.55 * percent);
        const R = (num >> 16) + amt;
        const G = (num >> 8 & 0x00FF) + amt;
        const B = (num & 0x0000FF) + amt;
        
        return '#' + (
            0x1000000 +
            (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 +
            (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 +
            (B < 255 ? (B < 1 ? 0 : B) : 255)
        ).toString(16).slice(1);
    }

    /**
     * Draw background hills
     */
    drawBackgroundHills(ctx) {
        // Draw distant hills
        ctx.fillStyle = 'rgba(144, 238, 144, 0.5)';
        ctx.beginPath();
        ctx.moveTo(0, this.arenaHeight);
        ctx.lineTo(0, 400);
        ctx.quadraticCurveTo(100, 300, 200, 380);
        ctx.quadraticCurveTo(300, 450, 400, 350);
        ctx.quadraticCurveTo(500, 280, 600, 370);
        ctx.quadraticCurveTo(700, 420, 800, 360);
        ctx.lineTo(this.arenaWidth, this.arenaHeight);
        ctx.fill();

        // Draw closer hills
        ctx.fillStyle = 'rgba(60, 179, 113, 0.4)';
        ctx.beginPath();
        ctx.moveTo(0, this.arenaHeight);
        ctx.lineTo(0, 480);
        ctx.quadraticCurveTo(150, 420, 300, 470);
        ctx.quadraticCurveTo(450, 520, 600, 450);
        ctx.quadraticCurveTo(750, 400, 800, 460);
        ctx.lineTo(this.arenaWidth, this.arenaHeight);
        ctx.fill();
    }

    /**
     * Draw ground base with grass and soil
     */
    drawGround(ctx) {
        const groundTop = this.groundY;
        const groundHeight = this.arenaHeight - groundTop;

        // Soil gradient
        const soilGradient = ctx.createLinearGradient(0, groundTop, 0, this.arenaHeight);
        soilGradient.addColorStop(0, '#7C4A1E');
        soilGradient.addColorStop(0.5, '#6B3F18');
        soilGradient.addColorStop(1, '#4E2C12');
        ctx.fillStyle = soilGradient;
        ctx.fillRect(0, groundTop, this.arenaWidth, groundHeight);

        // Grass strip
        const grassGradient = ctx.createLinearGradient(0, groundTop - 10, 0, groundTop + 10);
        grassGradient.addColorStop(0, '#7CFC00');
        grassGradient.addColorStop(0.6, '#32CD32');
        grassGradient.addColorStop(1, '#228B22');
        ctx.fillStyle = grassGradient;
        ctx.fillRect(0, groundTop - 10, this.arenaWidth, 12);

        // Grass blades
        ctx.strokeStyle = 'rgba(34, 139, 34, 0.8)';
        ctx.lineWidth = 2;
        for (let x = 8; x < this.arenaWidth; x += 18) {
            const bladeHeight = 6 + Math.round((Math.sin(x * 0.15) + 1) * 4);
            ctx.beginPath();
            ctx.moveTo(x, groundTop - 2);
            ctx.lineTo(x - 3, groundTop - 2 - bladeHeight);
            ctx.stroke();
        }

        // Pebbles
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        for (let x = 30; x < this.arenaWidth; x += 120) {
            const y = groundTop + 18 + (x % 3) * 4;
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    /**
     * Draw obstacles/platforms (wooden style)
     */
    drawObstacles(ctx) {
        this.obstacles.forEach(obstacle => {
            if (obstacle.type === 'platform') {
                const x = obstacle.x;
                const y = obstacle.y;
                const w = obstacle.width;
                const h = obstacle.height;
                
                // Wooden platform base
                const woodGradient = ctx.createLinearGradient(x, y, x, y + h);
                woodGradient.addColorStop(0, '#DEB887'); // Burlywood
                woodGradient.addColorStop(0.5, '#CD853F'); // Peru
                woodGradient.addColorStop(1, '#8B4513'); // SaddleBrown
                
                ctx.fillStyle = woodGradient;
                ctx.beginPath();
                ctx.roundRect(x, y, w, h, 3);
                ctx.fill();
                
                // Wood grain lines
                ctx.strokeStyle = '#A0522D';
                ctx.lineWidth = 1;
                for (let i = 0; i < w; i += 30) {
                    ctx.beginPath();
                    ctx.moveTo(x + i + 5, y + 2);
                    ctx.lineTo(x + i + 5, y + h - 2);
                    ctx.stroke();
                }
                
                // Top edge highlight
                ctx.fillStyle = '#FFE4C4';
                ctx.fillRect(x + 2, y + 1, w - 4, 3);
                
                // Bottom shadow
                ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.fillRect(x, y + h, w, 4);
                
                // Side borders
                ctx.strokeStyle = '#654321';
                ctx.lineWidth = 2;
                ctx.strokeRect(x, y, w, h);
            }
        });
    }

    /**
     * Draw decorations (trees, bushes, signs)
     */
    drawDecorations(ctx) {
        this.decorations.forEach(dec => {
            if (dec.type === 'tree') {
                this.drawTree(ctx, dec.x, dec.y, dec.size);
            } else if (dec.type === 'bush') {
                this.drawBush(ctx, dec.x, dec.y, dec.size);
            } else if (dec.type === 'sign') {
                // Draw directional sign
                ctx.font = 'bold 24px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(dec.text, dec.x, dec.y);
            }
        });
    }

    /**
     * Draw a tree
     */
    drawTree(ctx, x, y, size) {
        // Tree trunk
        ctx.fillStyle = '#CD853F';
        ctx.fillRect(x - size * 0.15, y, size * 0.3, size * 0.8);
        
        // Tree trunk detail
        ctx.strokeStyle = '#8B4513';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - size * 0.05, y + size * 0.2);
        ctx.lineTo(x - size * 0.05, y + size * 0.6);
        ctx.stroke();
        
        // Tree foliage (rounded rectangle/circle)
        const foliageGradient = ctx.createRadialGradient(
            x, y - size * 0.3, size * 0.1,
            x, y - size * 0.3, size * 0.6
        );
        foliageGradient.addColorStop(0, '#90EE90');
        foliageGradient.addColorStop(0.7, '#32CD32');
        foliageGradient.addColorStop(1, '#228B22');
        
        ctx.fillStyle = foliageGradient;
        ctx.beginPath();
        ctx.arc(x, y - size * 0.3, size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        
        // Foliage highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.beginPath();
        ctx.arc(x - size * 0.15, y - size * 0.45, size * 0.2, 0, Math.PI * 2);
        ctx.fill();
    }

    /**
     * Draw a bush
     */
    drawBush(ctx, x, y, size) {
        const bushGradient = ctx.createRadialGradient(
            x, y, size * 0.2,
            x, y, size
        );
        bushGradient.addColorStop(0, '#98FB98');
        bushGradient.addColorStop(0.6, '#3CB371');
        bushGradient.addColorStop(1, '#2E8B57');
        
        ctx.fillStyle = bushGradient;
        
        // Draw overlapping circles for bush effect
        ctx.beginPath();
        ctx.arc(x - size * 0.3, y, size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(x + size * 0.3, y, size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(x, y - size * 0.2, size * 0.6, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Initialize game when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.game = new TagGame();
});
