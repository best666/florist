import { Transform } from 'class-transformer';
import { IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class IdentifyPlantDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  public imageUrl!: string;
}

export class DailyAdviceDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  public flowerIds?: string[];

  @IsOptional()
  @IsBoolean()
  public forceRefresh?: boolean;
}
