import { NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';

export const POST = handleApiRoute(
  {
    requireAuth: false,
  },
  async () => {
    const response = NextResponse.json({ message: 'Logged out successfully / تم تسجيل الخروج بنجاح' });
    
    // Clear cookie
    response.cookies.set('token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      expires: new Date(0),
      path: '/',
    });

    return response;
  }
);


