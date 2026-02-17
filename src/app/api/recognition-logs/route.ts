import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// GET - Lịch sử nhận dạng
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '30');
        const cameraId = searchParams.get('cameraId');
        const employeeId = searchParams.get('employeeId');
        const isKnown = searchParams.get('isKnown');
        const dateFrom = searchParams.get('dateFrom');
        const dateTo = searchParams.get('dateTo');

        const where: Record<string, unknown> = {};
        if (cameraId) where.cameraId = cameraId;
        if (employeeId) where.employeeId = employeeId;
        if (isKnown !== null && isKnown !== undefined) where.isKnown = isKnown === 'true';
        if (dateFrom || dateTo) {
            where.detectedAt = {};
            if (dateFrom) (where.detectedAt as Record<string, unknown>).gte = new Date(dateFrom);
            if (dateTo) (where.detectedAt as Record<string, unknown>).lte = new Date(dateTo);
        }

        const [logs, total] = await Promise.all([
            prisma.recognitionLog.findMany({
                where,
                include: {
                    employee: { select: { id: true, fullName: true, employeeCode: true, avatar: true } },
                    camera: { select: { id: true, name: true } },
                },
                orderBy: { detectedAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.recognitionLog.count({ where }),
        ]);

        return NextResponse.json({
            logs,
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}

// POST - Thêm log nhận dạng (từ stream server)
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { employeeId, cameraId, confidence, isKnown, snapshot } = body;

        const log = await prisma.recognitionLog.create({
            data: {
                employeeId: employeeId || null,
                cameraId,
                confidence,
                isKnown,
                snapshot,
            },
        });

        return NextResponse.json(log, { status: 201 });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
