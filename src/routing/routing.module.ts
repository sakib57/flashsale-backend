import { Global, Module } from '@nestjs/common';
import { SortingHatService } from './sorting-hat.service';

@Global()
@Module({
  providers: [SortingHatService],
  exports: [SortingHatService],
})
export class RoutingModule {}
