import { Global, Module } from '@nestjs/common';
import { RuntimeCacheService } from '../services/runtime-cache.service';
import { TokenService } from '../services/token.service';

@Global()
@Module({
  providers: [RuntimeCacheService, TokenService],
  exports: [RuntimeCacheService, TokenService],
})
export class CommonInfraModule {}
