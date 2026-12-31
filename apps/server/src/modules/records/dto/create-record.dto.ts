import { RecordActionType } from '@florist/contracts';
import { Transform } from 'class-transformer';
import { IsEnum, IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateRecordDto {
  @IsEnum(RecordActionType)
  public actionType!: RecordActionType;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200, { message: '备注最多 200 字' })
  public note?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(512)
  public imageUrl?: string;

  @IsOptional()
  @IsISO8601({}, { message: '时间格式不正确' })
  public createdAt?: string;
}
