import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { IntegrationsConfigService } from './integrations-config.service';

@Controller(['integrations-config', 'ppm/integrations-config'])
export class IntegrationsConfigController {
  constructor(private readonly svc: IntegrationsConfigService) {}

  @Get()
  list() {
    return this.svc.list();
  }

  @Get(':type')
  getOne(@Param('type') type: string) {
    return this.svc.getOne(type);
  }

  @Put(':type')
  upsert(@Param('type') type: string, @Body() body: any) {
    return this.svc.upsert(type, body);
  }

  @Post(':type/reveal')
  reveal(@Param('type') type: string) {
    return this.svc.reveal(type);
  }

  @Post('import-env')
  importEnv() {
    return this.svc.importFromEnv();
  }
}


