import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Store } from './entities/store.entity';

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Store)
    private storeRepo: Repository<Store>,
  ) {}

  async createStore(name: string, subdomain: string): Promise<Store> {
    const store = this.storeRepo.create({ name, subdomain });
    return this.storeRepo.save(store);
  }

  async findAllStores(): Promise<Store[]> {
    return this.storeRepo.find();
  }
}
