import { IsNumber, IsOptional, IsArray, ValidateNested, IsString, Length, Min, Max, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

export class BudgetItemDto {
  @IsOptional()
  id?: string;

  @IsString()
  @Length(1, 100)
  name!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  amount!: number;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  category?: string;

  @IsOptional()
  @IsBoolean()
  recurring?: boolean;
}

export class CreateBudgetDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  monthlyIncome!: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetItemDto)
  expenses?: BudgetItemDto[];
}
