import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateUserDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20, { message: '昵称最多 20 字' })
  public nickname?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  public avatarUrl?: string;

  /** 1–20 字；空字符串表示清空城市。 */
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20, { message: '城市名最多 20 字' })
  public cityName?: string;
}
