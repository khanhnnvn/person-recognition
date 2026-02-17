const { Client } = require('pg');
const { execSync } = require('child_process');
require('dotenv').config();

const DB_NAME = 'person_recognition';

async function setupDatabase() {
  console.log('🔧 Thiết lập cơ sở dữ liệu Person Recognition...\n');

  // Kết nối PostgreSQL để tạo database
  const client = new Client({
    host: '100.67.197.73',
    port: 5432,
    user: 'postgres',
    password: 'moitinhdau',
    database: 'postgres',
  });

  try {
    await client.connect();
    console.log('✅ Kết nối PostgreSQL thành công');

    // Kiểm tra database tồn tại
    const result = await client.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [DB_NAME]
    );

    if (result.rows.length === 0) {
      await client.query(`CREATE DATABASE ${DB_NAME}`);
      console.log(`✅ Đã tạo database: ${DB_NAME}`);
    } else {
      console.log(`ℹ️  Database "${DB_NAME}" đã tồn tại`);
    }

    await client.end();

    // Chạy Prisma migrate
    console.log('\n🔄 Chạy Prisma migrate...');
    execSync('npx prisma migrate dev --name init', {
      stdio: 'inherit',
      cwd: process.cwd(),
    });

    console.log('\n🔄 Generate Prisma Client...');
    execSync('npx prisma generate', {
      stdio: 'inherit',
      cwd: process.cwd(),
    });

    console.log('\n✅ Thiết lập database hoàn tất!');
  } catch (error) {
    console.error('❌ Lỗi:', error.message);
    process.exit(1);
  }
}

setupDatabase();
