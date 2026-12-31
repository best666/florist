import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { AiService } from './ai.service';
import { DailyAdviceDto, IdentifyPlantDto } from './dto/ai.dto';

@Controller('ai')
export class AiController {
  public constructor(private readonly aiService: AiService) {}

  @Post('identify-plant')
  @HttpCode(HttpStatus.OK)
  public identifyPlant(@CurrentUserId() userId: string, @Body() dto: IdentifyPlantDto) {
    return this.aiService.identifyPlant(userId, dto.imageUrl);
  }

  @Post('daily-advice')
  @HttpCode(HttpStatus.OK)
  public dailyAdvice(@CurrentUserId() userId: string, @Body() dto: DailyAdviceDto) {
    return this.aiService.dailyAdvice(userId, dto);
  }
}
