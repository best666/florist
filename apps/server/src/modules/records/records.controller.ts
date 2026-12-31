import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { CreateRecordDto } from './dto/create-record.dto';
import { RecordsService } from './records.service';

@Controller()
export class RecordsController {
  public constructor(private readonly recordsService: RecordsService) {}

  @Get('flowers/:id/records')
  public list(
    @CurrentUserId() userId: string,
    @Param('id') flowerId: string,
    @Query('limit') limit?: string,
  ) {
    return this.recordsService.list(userId, flowerId, limit);
  }

  @Post('flowers/:id/records')
  @HttpCode(HttpStatus.OK)
  public create(
    @CurrentUserId() userId: string,
    @Param('id') flowerId: string,
    @Body() dto: CreateRecordDto,
  ) {
    return this.recordsService.create(userId, flowerId, dto);
  }

  @Delete('records/:id')
  @HttpCode(HttpStatus.OK)
  public remove(@CurrentUserId() userId: string, @Param('id') recordId: string) {
    return this.recordsService.remove(userId, recordId);
  }
}
