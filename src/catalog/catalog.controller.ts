import { Controller, Post, Get, Body } from '@nestjs/common';
import { CatalogService } from './catalog.service';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Post('stores')
  async createStore(@Body() body: { name: string; subdomain: string }) {
    return this.catalogService.createStore(body.name, body.subdomain);
  }

  @Get('stores')
  async getStores() {
    return this.catalogService.findAllStores();
  }
}
