import { Module } from '@nestjs/common';
import { LenderPullsModule } from '../lender-pulls/lender-pulls.module';
import { McpController } from './mcp.controller';

@Module({
  imports: [LenderPullsModule],
  controllers: [McpController],
})
export class McpModule {}
