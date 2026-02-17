import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// GET - Danh sách nhân viên
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const search = searchParams.get('search') || '';
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '20');

        const where = search
            ? {
                OR: [
                    { fullName: { contains: search, mode: 'insensitive' as const } },
                    { employeeCode: { contains: search, mode: 'insensitive' as const } },
                    { department: { contains: search, mode: 'insensitive' as const } },
                ],
            }
            : {};

        const [employees, total] = await Promise.all([
            prisma.employee.findMany({
                where,
                include: {
                    faceData: { select: { id: true, imageUrl: true, quality: true, createdAt: true } },
                    _count: { select: { recognitions: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.employee.count({ where }),
        ]);

        return NextResponse.json({
            employees,
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) {
        console.error('Lỗi lấy danh sách nhân viên:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}

// POST - Thêm nhân viên mới
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { employeeCode, fullName, email, phone, position, department } = body;

        if (!employeeCode || !fullName) {
            return NextResponse.json(
                { error: 'Mã nhân viên và họ tên là bắt buộc' },
                { status: 400 }
            );
        }

        const existing = await prisma.employee.findUnique({
            where: { employeeCode },
        });
        if (existing) {
            return NextResponse.json({ error: 'Mã nhân viên đã tồn tại' }, { status: 409 });
        }

        const employee = await prisma.employee.create({
            data: { employeeCode, fullName, email, phone, position, department },
        });

        return NextResponse.json(employee, { status: 201 });
    } catch (error) {
        console.error('Lỗi thêm nhân viên:', error);
        return NextResponse.json({ error: 'Lỗi server' }, { status: 500 });
    }
}
