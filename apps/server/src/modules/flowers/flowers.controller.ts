import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { CreateFlowerDto, UpdateFlowerDto } from './dto/flower.dto';
import { FlowersService } from './flowers.service';

@Controller('flowers')
export class FlowersController {
  public constructor(private readonly flowersService: FlowersService) {}

  @Get()
  public list(@CurrentUserId() userId: string) {
    return this.flowersService.list(userId);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  public create(@CurrentUserId() userId: string, @Body() dto: CreateFlowerDto) {
    return this.flowersService.create(userId, dto);
  }

  @Get(':id')
  public getOne(@CurrentUserId() userId: string, @Param('id') flowerId: string) {
    return this.flowersService.getOne(userId, flowerId);
  }

  @Patch(':id')
  public update(
    @CurrentUserId() userId: string,
    @Param('id') flowerId: string,
    @Body() dto: UpdateFlowerDto,
  ) {
    return this.flowersService.update(userId, flowerId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  public remove(@CurrentUserId() userId: string, @Param('id') flowerId: string) {
    return this.flowersService.remove(userId, flowerId);
  }
}
