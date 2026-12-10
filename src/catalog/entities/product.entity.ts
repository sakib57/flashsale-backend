import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { Store } from './store.entity';
import { Variant } from './variant.entity';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  storeId: string;

  @ManyToOne(() => Store, (store) => store.products)
  store: Store;

  @Column()
  title: string;

  @OneToMany(() => Variant, (variant) => variant.product)
  variants: Variant[];
}
