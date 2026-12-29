import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { CreateRoomTypeDto } from './dto/create-room-type.dto';
import { QueryRoomTypeDto } from './dto/query-room-type.dto';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto';
import { RoomTypesService } from './room-types.service';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('room-types')
@Controller('room-types')
export class RoomTypesController {
  constructor(private readonly roomTypes: RoomTypesService) {}

  // Declared before ':id' so "available" is not parsed as an id.
  @Get('available')
  @Public()
  findAvailable(@Query() query: AvailabilityQueryDto) {
    return this.roomTypes.findAvailable(query);
  }

  @Get()
  @Public()
  findAll(@Query() query: QueryRoomTypeDto) {
    return this.roomTypes.findAll(query);
  }

  @Get(':id')
  @Public()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.roomTypes.findOne(id);
  }

  @Post()
  @Roles('MANAGER')
  create(@Body() dto: CreateRoomTypeDto) {
    return this.roomTypes.create(dto);
  }

  @Patch(':id')
  @Roles('MANAGER')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoomTypeDto,
  ) {
    return this.roomTypes.update(id, dto);
  }

  @Delete(':id')
  @Roles('MANAGER')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.roomTypes.remove(id);
  }
}
