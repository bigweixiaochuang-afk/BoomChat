const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.static(__dirname));

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const users = {};
const messages = {};

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

io.on('connection', (socket) => {
    console.log('用户连接:', socket.id);

    socket.on('login', (userId) => {
        users[userId] = socket.id;
        socket.userId = userId;
        console.log(`用户 ${userId} 登录，SocketID: ${socket.id}`);
        
        if (!messages[userId]) {
            messages[userId] = [];
        }
    });

    socket.on('send_message', (data) => {
        const { from, to, content, type } = data;
        const msg = {
            id: Date.now(),
            from,
            to,
            content,
            type,
            time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        };

        if (!messages[to]) messages[to] = [];
        if (!messages[from]) messages[from] = [];
        
        messages[to].push({ ...msg, sent: false });
        messages[from].push({ ...msg, sent: true });

        const targetSocket = users[to];
        if (targetSocket) {
            io.to(targetSocket).emit('new_message', msg);
            console.log(`消息发送成功: ${from} -> ${to}`);
        } else {
            console.log(`目标用户 ${to} 不在线`);
        }
    });

    socket.on('send_bomb', (data) => {
        const { from, to } = data;
        const msg = {
            id: Date.now(),
            from,
            to,
            content: 'bomb',
            type: 'bomb',
            time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        };

        if (!messages[to]) messages[to] = [];
        if (!messages[from]) messages[from] = [];
        
        messages[to].push({ ...msg, sent: false });
        messages[from].push({ ...msg, sent: true });

        const targetSocket = users[to];
        if (targetSocket) {
            io.to(targetSocket).emit('new_bomb', msg);
            console.log(`炸弹发送成功: ${from} -> ${to}`);
        } else {
            console.log(`目标用户 ${to} 不在线`);
        }
    });

    socket.on('get_messages', (userId) => {
        const userMessages = messages[userId] || [];
        socket.emit('messages_history', userMessages);
    });

    socket.on('disconnect', () => {
        console.log('用户断开连接:', socket.id);
        if (socket.userId) {
            delete users[socket.userId];
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
});