import { Module } from '@nestjs/common';
import { WeatherModule } from '../weather/weather.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [WeatherModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
