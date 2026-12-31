import { Module } from '@nestjs/common';
import { WeatherModule } from '../weather/weather.module';
import { AiAgentClient } from './ai-agent.client';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

@Module({
  imports: [WeatherModule],
  controllers: [AiController],
  providers: [AiService, AiAgentClient],
})
export class AiModule {}
