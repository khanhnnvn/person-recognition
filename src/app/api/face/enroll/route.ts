import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// POST - Đăng ký khuôn mặt
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { employeeId, image } = body;

        if (!employeeId || !image) {
            return NextResponse.json(
                { error: 'employeeId và image là bắt buộc' },
                { status: 400 }
            );
        }

        // Lấy thông tin nhân viên
        const employee = await prisma.employee.findUnique({
            where: { id: employeeId },
        });
        if (!employee) {
            return NextResponse.json({ error: 'Không tìm thấy nhân viên' }, { status: 404 });
        }

        // Gọi Face Service trên DGX để enroll
        const faceResponse = await fetch(`${process.env.FACE_SERVICE_URL}/api/enroll`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                image,
                employee_id: employeeId,
                employee_name: employee.fullName,
            }),
        });

        if (!faceResponse.ok) {
            return NextResponse.json(
                { error: 'Lỗi kết nối Face Service trên DGX' },
                { status: 502 }
            );
        }

        const faceResult = await faceResponse.json();

        if (!faceResult.success) {
            return NextResponse.json(
                { error: faceResult.message || 'Không phát hiện khuôn mặt' },
                { status: 400 }
            );
        }

        // Lưu embedding vào database
        const faceData = await prisma.faceData.create({
            data: {
                employeeId,
                embedding: faceResult.embedding,
                imageUrl: image.substring(0, 200) + '...', // Lưu preview URL
                quality: faceResult.quality || 0,
            },
        });

        return NextResponse.json({
            success: true,
            faceData: { id: faceData.id, quality: faceData.quality },
            message: faceResult.message,
        });
    } catch (error) {
        console.error('Lỗi đăng ký khuôn mặt:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
