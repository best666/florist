import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  public getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
