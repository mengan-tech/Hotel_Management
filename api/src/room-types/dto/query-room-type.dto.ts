import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QueryRoomTypeDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;
}
