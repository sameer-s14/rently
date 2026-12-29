import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MODELS } from './schemas';

/** Every module may use any model. Business rules stay in the owning service. */
@Global()
@Module({ imports: [MongooseModule.forFeature(MODELS)], exports: [MongooseModule] })
export class DatabaseModule {}
