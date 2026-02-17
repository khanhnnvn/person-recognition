import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// GET - Thống kê tổng quan
export async function GET() {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const [
            totalEmployees,
            totalCameras,
            activeCameras,
            todayRecognitions,
            todayKnown,
            todayUnknown,
            recentLogs,
        ] = await Promise.all([
            prisma.employee.count({ where: { isActive: true } }),
            prisma.camera.count(),
            prisma.camera.count({ where: { isActive: true } }),
            prisma.recognitionLog.count({
                where: { detectedAt: { gte: today, lt: tomorrow } },
            }),
            prisma.recognitionLog.count({
                where: { detectedAt: { gte: today, lt: tomorrow }, isKnown: true },
            }),
            prisma.recognitionLog.count({
                where: { detectedAt: { gte: today, lt: tomorrow }, isKnown: false },
            }),
            prisma.recognitionLog.findMany({
                where: { detectedAt: { gte: today, lt: tomorrow } },
                include: {
                    employee: { select: { fullName: true, employeeCode: true } },
                    camera: { select: { name: true } },
                },
                orderBy: { detectedAt: 'desc' },
                take: 10,
            }),
        ]);

        return NextResponse.json({
            stats: {
                totalEmployees,
                totalCameras,
                activeCameras,
                todayRecognitions,
                todayKnown,
                todayUnknown,
            },
            recentLogs,
        });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
