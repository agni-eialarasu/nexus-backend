import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'nexus-backend',
      auth: {
        SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET ? `set (${process.env.SUPABASE_JWT_SECRET.length} chars)` : 'MISSING',
        SUPABASE_URL: process.env.SUPABASE_URL ? `set (${process.env.SUPABASE_URL})` : 'MISSING',
      },
    };
  }
}
