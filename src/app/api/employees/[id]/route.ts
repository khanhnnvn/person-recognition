import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// GET - Chi tiết nhân viên
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const employee = await prisma.employee.findUnique({
            where: { id },
            include: {
                faceData: true,
                recognitions: {
                    orderBy: { detectedAt: 'desc' },
                    take: 20,
                    include: { camera: { select: { name: true } } },
                },
            },
        });

        if (!employee) {
            return NextResponse.json({ error: 'Không tìm thấy nhân viên' }, { status: 404 });
        }

        return NextResponse.json(employee);
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}

// PUT - Cập nhật nhân viên
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await request.json();

        const employee = await prisma.employee.update({
            where: { id },
            data: body,
        });

        return NextResponse.json(employee);
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}

// DELETE - Xóa nhân viên
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        // Xóa embeddings trên DGX nếu có
        try {
            await fetch(`${process.env.FACE_SERVICE_URL}/api/embeddings/${id}`, {
                method: 'DELETE',
            });
        } catch {
            // Bỏ qua lỗi DGX
        }

        await prisma.employee.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Lỗi:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
