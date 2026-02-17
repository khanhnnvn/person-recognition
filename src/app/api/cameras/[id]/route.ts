import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// DELETE camera
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        await prisma.camera.delete({ where: { id } });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}

// PUT - Cập nhật camera
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await request.json();
        const camera = await prisma.camera.update({
            where: { id },
            data: body,
        });
        return NextResponse.json(camera);
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
