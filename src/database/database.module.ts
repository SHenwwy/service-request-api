import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Env } from '../config/env.js';
import { dataSourceOptions } from './data-source-options.js';

@Module({
  imports: [TypeOrmModule.forRootAsync({ inject: [Env], useFactory: dataSourceOptions })],
})
export class DatabaseModule {}
