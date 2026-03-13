const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const cors = require('cors');

const app = express();
app.use(cors());

// Serve static files from the current directory
app.use(express.static(__dirname));

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// In-memory Database
// This stores all the localStorage keys and their stringified values.
let globalDb = {
    'iccham_users': '{}',
    'iccham_matches': '{}',
    'iccham_chats': '{}',
    'iccham_likes': '{}',
    'iccham_blocks': '{}',
    'iccham_comments': '{}',
    'iccham_calls': '{}'
};

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // 1. Immediately send the current global state to the newly connected client
    socket.emit('db_init', globalDb);

    // 2. Listen for updates from any client
    socket.on('db_update', (data) => {
        const { key, value } = data;
        
        // Update our global in-memory store
        globalDb[key] = value;
        console.log(`[DB UPDATE] Key: ${key} updated by ${socket.id}. Size: ${value.length} chars`);

        // Broadcast to all *other* connected clients
        socket.broadcast.emit('db_broadcast', { key, value });
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`=================================`);
    console.log(`🚀 Iccham Sync Server Running!`);
    console.log(`👉 http://localhost:${PORT}`);
    console.log(`=================================`);
});
