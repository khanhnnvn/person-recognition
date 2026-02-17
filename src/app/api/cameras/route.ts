import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// GET - Danh sách camera
export async function GET() {
    try {
        const cameras = await prisma.camera.findMany({
            include: {
                _count: { select: { recognitions: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        return NextResponse.json({ cameras });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}

// POST - Thêm camera
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { name, type, sourceUrl, location } = body;

        if (!name || !type) {
            return NextResponse.json(
                { error: 'Tên camera và loại là bắt buộc' },
                { status: 400 }
            );
        }

        const camera = await prisma.camera.create({
            data: {
                name,
                type,
                sourceUrl: sourceUrl || 'browser',
                location,
            },
        });

        return NextResponse.json(camera, { status: 201 });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
