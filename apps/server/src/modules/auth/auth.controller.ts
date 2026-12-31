import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { ScanConfirmDto, WechatLoginDto } from './dto/auth.dto';

const H5_SCAN_START_LIMIT_PER_MINUTE = 10;
const ONE_MINUTE_MS = 60_000;

@Controller('auth')
export class AuthController {
  public constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login/wechat')
  @HttpCode(HttpStatus.OK)
  public loginWechat(@Body() dto: WechatLoginDto) {
    return this.authService.loginWechat(dto.code);
  }

  @Public()
  @Post('h5/scan')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: H5_SCAN_START_LIMIT_PER_MINUTE, ttl: ONE_MINUTE_MS } })
  public startH5Scan() {
    return this.authService.startH5ScanLogin();
  }

  /** H5 每 3 秒轮询，不占全局限流。 */
  @Public()
  @Get('h5/scan/:scene')
  @SkipThrottle()
  public getH5ScanStatus(@Param('scene') scene: string) {
    return this.authService.getH5ScanStatus(scene);
  }

  @Public()
  @Post('wechat/scan/confirm')
  @HttpCode(HttpStatus.OK)
  public confirmWechatScan(@Body() dto: ScanConfirmDto) {
    return this.authService.confirmWechatScan(dto.scene, dto.code);
  }
}
