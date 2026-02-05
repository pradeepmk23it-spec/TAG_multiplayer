# 🏃 Tag! - Online Multiplayer Tag Game

A browser-based real-time multiplayer tag game where players from different locations can join the same room and play together. Built with HTML5 Canvas, Node.js, and Socket.IO.

![Tag Game](https://img.shields.io/badge/Game-Multiplayer%20Tag-blue)
![Node.js](https://img.shields.io/badge/Node.js-16%2B-green)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.x-black)

## 🎮 Game Features

- **Real-time Multiplayer**: Play with 2-6 players in the same room
- **Room System**: Create or join rooms with unique 6-character codes
- **Smooth Movement**: Client-side prediction for lag-free gameplay
- **Mobile Support**: Touch controls for mobile devices
- **Visual Indicators**: Clear indication of who is "IT"
- **Cross-Platform**: Works on any modern web browser

## 🎯 How to Play

1. **Create or Join**: Create a new room or join with a room code
2. **Movement**: Use WASD or Arrow keys (or on-screen D-pad on mobile)
3. **If you're IT**: Chase and tag other players!
4. **If you're NOT IT**: Run away!
5. **Tag**: When IT touches another player, that player becomes the new IT

## 🚀 Quick Start

### Prerequisites

- Node.js 16 or higher
- npm or yarn

### Local Development

1. **Clone/Download the project**

2. **Install dependencies**
   ```bash
   cd tag-game/server
   npm install
   ```

3. **Start the server**
   ```bash
   npm start
   ```

4. **Open the game**
   - Navigate to `http://localhost:3000` in your browser
   - Open multiple tabs or share the URL to test multiplayer

## 📂 Project Structure

```
tag-game/
├── server/
│   ├── server.js          # Express + Socket.IO server
│   ├── roomManager.js     # Room and player management
│   └── package.json       # Server dependencies
├── client/
│   ├── index.html         # Main HTML file
│   ├── style.css          # Styles
│   ├── game.js            # Game logic and rendering
│   └── socket.js          # Socket.IO client wrapper
└── README.md
```

## 🌐 Deployment

### Deploy to Render (Recommended)

1. **Create a Render account** at [render.com](https://render.com)

2. **Create a new Web Service**
   - Connect your GitHub repository
   - Or use "Deploy from URL"

3. **Configure the service**
   ```
   Name: tag-game
   Environment: Node
   Build Command: cd server && npm install
   Start Command: cd server && npm start
   ```

4. **Set environment variables**
   ```
   PORT=3000
   NODE_ENV=production
   ```

5. **Deploy!**

### Deploy to Railway

1. **Create a Railway account** at [railway.app](https://railway.app)

2. **New Project → Deploy from GitHub**

3. **Add configuration**
   - Root Directory: `server`
   - Start Command: `npm start`

4. **Generate a domain** in Settings

### Deploy to Vercel (Serverless)

For Vercel, you'll need to adjust the server for serverless:

1. Create `vercel.json` in root:
   ```json
   {
     "version": 2,
     "builds": [
       { "src": "server/server.js", "use": "@vercel/node" }
     ],
     "routes": [
       { "src": "/(.*)", "dest": "server/server.js" }
     ]
   }
   ```

2. Deploy with `vercel` CLI or connect GitHub

**Note**: WebSocket support on Vercel may require additional configuration.

### Deploy to Heroku

1. Create `Procfile` in root:
   ```
   web: cd server && npm start
   ```

2. Deploy:
   ```bash
   heroku create your-tag-game
   git push heroku main
   ```

## ⚙️ Configuration

### Server Configuration

Edit `server/server.js` to modify:

```javascript
// Port
const PORT = process.env.PORT || 3000;

// Arena dimensions (in roomManager.js)
arenaWidth: 800,
arenaHeight: 600,

// Game tick rate (updates per second)
setInterval(() => { ... }, 50); // 20 ticks/second
```

### Client Configuration

Edit `client/game.js` to modify:

```javascript
// Player movement speed
this.playerSpeed = 200; // pixels per second

// Network update rate
this.networkUpdateInterval = 1000 / 20; // 20 updates per second
```

## 🛠️ Technical Details

### Architecture

- **Server**: Node.js + Express + Socket.IO
- **Client**: Vanilla JavaScript + HTML5 Canvas
- **Protocol**: WebSocket for real-time communication

### Network Optimization

- Client-side prediction for responsive movement
- Position interpolation for smooth remote player movement
- Server reconciliation for authoritative game state
- 20 tick/second server updates
- 60 FPS client rendering

### Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `createRoom` | C→S | Create new room |
| `joinRoom` | C→S | Join existing room |
| `startGame` | C→S | Start the game |
| `playerMove` | C→S | Send position update |
| `roomCreated` | S→C | Room creation confirmed |
| `playerMoved` | S→C | Remote player position |
| `gameSync` | S→C | Full game state sync |
| `tagOccurred` | S→C | Tag happened |

## 🐛 Troubleshooting

### Connection Issues

- Ensure the server is running
- Check firewall settings
- Verify WebSocket support in browser

### Lag/Desync

- Check network latency
- Reduce game tick rate if needed
- Enable server-side validation

### Mobile Issues

- Ensure touch events are enabled
- Check viewport settings
- Test on different devices

## 📝 License

MIT License - Feel free to use and modify!

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## 🎉 Credits

Built with ❤️ using:
- [Socket.IO](https://socket.io/)
- [Express.js](https://expressjs.com/)
- [HTML5 Canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)

---

**Enjoy playing Tag! 🏃‍♂️🏷️**
