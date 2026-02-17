/**
 * Stream Server - WebSocket Server quản lý 10 luồng camera đồng thời
 * Kết nối giữa browser cameras và DGX Face Service
 */

const { Server } = require('socket.io');
const http = require('http');
const { StreamManager } = require('./stream-manager');

const PORT = process.env.STREAM_SERVER_PORT || 8002;
const FACE_SERVICE_URL = process.env.FACE_SERVICE_URL || 'http://100.124.226.75:8001';

const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            status: 'healthy',
            activeStreams: streamManager ? streamManager.getActiveStreamCount() : 0,
        }));
    } else {
        res.writeHead(404);
        res.end();
    }
});

const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 10 * 1024 * 1024, // 10MB cho frames
});

const streamManager = new StreamManager(FACE_SERVICE_URL, io);

io.on('connection', (socket) => {
    console.log(`📡 Client kết nối: ${socket.id}`);

    // Client gửi frame từ browser camera
    socket.on('camera-frame', async (data) => {
        const { cameraId, frame } = data;
        if (cameraId && frame) {
            await streamManager.processFrame(cameraId, frame, socket);
        }
    });

    // Client đăng ký xem stream
    socket.on('subscribe-camera', (cameraId) => {
        socket.join(`camera-${cameraId}`);
        console.log(`👁️ Client ${socket.id} đang xem camera ${cameraId}`);
    });

    // Client hủy xem stream
    socket.on('unsubscribe-camera', (cameraId) => {
        socket.leave(`camera-${cameraId}`);
    });

    // Lấy danh sách streams hoạt động
    socket.on('get-active-streams', (callback) => {
        if (typeof callback === 'function') {
            callback(streamManager.getActiveStreams());
        }
    });

    socket.on('disconnect', () => {
        console.log(`❌ Client ngắt kết nối: ${socket.id}`);
        streamManager.removeClientStreams(socket.id);
    });
});

server.listen(PORT, () => {
    console.log(`\n🚀 Stream Server đang chạy trên port ${PORT}`);
    console.log(`📡 Face Service URL: ${FACE_SERVICE_URL}`);
    console.log(`🔧 Max streams: ${streamManager.maxStreams}\n`);
});

module.exports = { server, io };
