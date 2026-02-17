/**
 * Stream Manager - Quản lý 10 luồng camera đồng thời
 * Thu thập frames, batch gửi tới DGX Face Service
 */

class StreamManager {
    constructor(faceServiceUrl, io) {
        this.faceServiceUrl = faceServiceUrl;
        this.io = io;
        this.maxStreams = parseInt(process.env.MAX_CONCURRENT_STREAMS) || 10;
        this.frameExtractFps = parseInt(process.env.FRAME_EXTRACT_FPS) || 3;
        this.activeStreams = new Map(); // cameraId -> { lastFrame, lastProcessed, socketId }
        this.frameBuffer = new Map();  // cameraId -> base64 frame
        this.clientStreamMap = new Map(); // socketId -> Set(cameraIds)

        // Batch processing interval
        this.batchInterval = Math.floor(1000 / this.frameExtractFps);
        this._startBatchProcessor();
    }

    async processFrame(cameraId, frame, socket) {
        // Giới hạn số luồng
        if (!this.activeStreams.has(cameraId) && this.activeStreams.size >= this.maxStreams) {
            socket.emit('error', {
                message: `Đã đạt giới hạn ${this.maxStreams} camera đồng thời`,
            });
            return;
        }

        // Rate limit: chỉ lấy frame theo FPS cấu hình
        const now = Date.now();
        const stream = this.activeStreams.get(cameraId);
        if (stream && now - stream.lastFrame < this.batchInterval) {
            return;
        }

        // Cập nhật stream
        this.activeStreams.set(cameraId, {
            lastFrame: now,
            lastProcessed: stream?.lastProcessed || 0,
            socketId: socket.id,
        });

        // Track client -> camera mapping
        if (!this.clientStreamMap.has(socket.id)) {
            this.clientStreamMap.set(socket.id, new Set());
        }
        this.clientStreamMap.get(socket.id).add(cameraId);

        // Buffer frame cho batch processing
        this.frameBuffer.set(cameraId, frame);

        // Broadcast frame về clients đang xem camera này
        this.io.to(`camera-${cameraId}`).emit('camera-preview', {
            cameraId,
            frame,
            timestamp: now,
        });
    }

    _startBatchProcessor() {
        setInterval(async () => {
            if (this.frameBuffer.size === 0) return;

            // Collect all buffered frames
            const frames = {};
            for (const [cameraId, frame] of this.frameBuffer) {
                frames[cameraId] = frame;
            }
            this.frameBuffer.clear();

            try {
                // Batch gửi tới DGX Face Service
                const response = await fetch(`${this.faceServiceUrl}/api/batch-process`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ frames }),
                    signal: AbortSignal.timeout(10000), // 10s timeout
                });

                if (!response.ok) {
                    console.error(`❌ Face Service error: ${response.status}`);
                    return;
                }

                const data = await response.json();

                // Broadcast kết quả nhận dạng về clients
                if (data.results) {
                    for (const [cameraId, results] of Object.entries(data.results)) {
                        this.io.to(`camera-${cameraId}`).emit('recognition-results', {
                            cameraId,
                            results,
                            processingTimeMs: data.processing_time_ms,
                            timestamp: Date.now(),
                        });

                        // Cũng broadcast global cho dashboard
                        this.io.emit('recognition-event', {
                            cameraId,
                            results,
                            timestamp: Date.now(),
                        });
                    }
                }
            } catch (error) {
                if (error.name !== 'AbortError') {
                    console.error(`❌ Lỗi gửi batch tới Face Service: ${error.message}`);
                }
            }
        }, this.batchInterval);
    }

    removeClientStreams(socketId) {
        const cameraIds = this.clientStreamMap.get(socketId);
        if (cameraIds) {
            for (const cameraId of cameraIds) {
                const stream = this.activeStreams.get(cameraId);
                if (stream && stream.socketId === socketId) {
                    this.activeStreams.delete(cameraId);
                    this.frameBuffer.delete(cameraId);
                    console.log(`🗑️ Đã xóa stream camera ${cameraId}`);
                }
            }
            this.clientStreamMap.delete(socketId);
        }
    }

    getActiveStreamCount() {
        return this.activeStreams.size;
    }

    getActiveStreams() {
        const streams = [];
        for (const [cameraId, data] of this.activeStreams) {
            streams.push({
                cameraId,
                lastFrame: data.lastFrame,
                socketId: data.socketId,
            });
        }
        return streams;
    }
}

module.exports = { StreamManager };
