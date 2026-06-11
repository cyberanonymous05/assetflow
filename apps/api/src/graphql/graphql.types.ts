import { Field, Float, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class NamedRef {
  @Field() id: string;
  @Field() name: string;
}

@ObjectType()
export class AssetGQL {
  @Field() id: string;
  @Field() assetCode: string;
  @Field() description: string;
  @Field() status: string;
  @Field() assetType: string;
  @Field(() => Float) unitPrice: number;
  @Field(() => Int) quantity: number;
  @Field(() => NamedRef) category: NamedRef;
  @Field(() => NamedRef) location: NamedRef;
  @Field(() => NamedRef, { nullable: true }) department?: NamedRef | null;
  @Field(() => NamedRef, { nullable: true }) custodian?: NamedRef | null;
  @Field(() => Date, { nullable: true }) capitalisationDate?: Date | null;
}

@ObjectType()
export class AssetPage {
  @Field(() => [AssetGQL]) rows: AssetGQL[];
  @Field(() => Int) total: number;
}

@ObjectType()
export class HierarchyNodeGQL {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => Int) level: number;
  @Field(() => String, { nullable: true }) parentId?: string | null;
}

@ObjectType()
export class DashboardKpisGQL {
  @Field(() => Int) totalAssets: number;
  @Field(() => Int) pendingMovements: number;
  @Field(() => Int) pendingDisposals: number;
  @Field(() => Float) totalValue: number;
}
