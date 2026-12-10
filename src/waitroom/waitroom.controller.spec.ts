import { Test, TestingModule } from '@nestjs/testing';
import { WaitroomController } from './waitroom.controller';

describe('WaitroomController', () => {
  let controller: WaitroomController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WaitroomController],
    }).compile();

    controller = module.get<WaitroomController>(WaitroomController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
