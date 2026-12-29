import { Body, ConflictException, Controller, Delete, Get, Global, HttpCode, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProductStatus, Role } from '@rently/shared';
import { Model } from 'mongoose';
import { CurrentUser, Public, Roles } from '../../common/auth';
import { escapeRegex, IdPipe, PageQuery, paginate } from '../../common/http';
import { Category, Product, UserDocument } from '../../database/schemas';
import { AuditService } from '../core/audit.service';
import { AvailabilityService } from './availability.service';
import { BlockDatesDto, BrowseQuery, CategoryDto, CreateProductDto, ProductDecisionDto, UpdateCategoryDto, UpdateProductDto } from './catalog.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private service: ProductsService, @InjectModel(Product.name) private products: Model<Product>) {}

  /** Browse approved listings. Open to guests. */
  @Public() @Get() browse(@Query() q: BrowseQuery) { return this.service.browse(q); }
  /** Cities and price range for the filter panel. */
  @Public() @Get('facets') facets() { return this.service.facets(); }
  @ApiBearerAuth() @Roles(Role.OWNER) @Get('mine') mine(@CurrentUser() u: UserDocument) { return this.service.mine(u); }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Get('admin')
  admin(@Query() q: PageQuery, @Query('status') status?: string, @Query('q') text?: string) {
    const known = Object.values(ProductStatus).includes(status as ProductStatus);
    return paginate(this.products, { deletedAt: null, ...(known && { status }), ...(text && { name: new RegExp(escapeRegex(String(text)), 'i') }) }, q,
      { populate: [{ path: 'owner', select: 'name email' }, { path: 'category', select: 'name' }] });
  }
  @Public() @Get(':id') detail(@Param('id', IdPipe) id: string, @CurrentUser() u?: UserDocument) { return this.service.detail(id, u); }

  /** Full record for editing, including the private serial number. */
  @ApiBearerAuth() @Get(':id/edit') editable(@Param('id', IdPipe) id: string, @CurrentUser() u: UserDocument) { return this.service.editable(id, u); }
  @ApiBearerAuth() @Roles(Role.OWNER) @Post() create(@CurrentUser() u: UserDocument, @Body() dto: CreateProductDto) { return this.service.create(u, dto); }
  @ApiBearerAuth() @Roles(Role.OWNER) @Patch(':id') update(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: UpdateProductDto) { return this.service.update(u, id, dto); }
  /** Send a draft or rejected listing for approval. */
  @ApiBearerAuth() @Roles(Role.OWNER) @Post(':id/submit') @HttpCode(200) submit(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.submit(u, id); }
  @ApiBearerAuth() @Roles(Role.OWNER) @Post(':id/pause') @HttpCode(200) pause(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.setPaused(u, id, true); }
  @ApiBearerAuth() @Roles(Role.OWNER) @Post(':id/resume') @HttpCode(200) resume(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.setPaused(u, id, false); }
  @ApiBearerAuth() @Roles(Role.OWNER) @Delete(':id') remove(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.remove(u, id); }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Post(':id/decision') @HttpCode(200)
  decide(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: ProductDecisionDto) { return this.service.decide(u, id, dto); }
}

@ApiTags('Availability')
@Controller('availability')
export class AvailabilityController {
  constructor(private availability: AvailabilityService, private products: ProductsService) {}
  /** Days that cannot be booked over the next year. */
  @Public() @Get(':productId') async get(@Param('productId', IdPipe) id: string) { return { unavailableDates: await this.availability.unavailable(id) }; }
  /** Block or reopen days on your own listing. */
  @ApiBearerAuth() @Roles(Role.OWNER) @Post(':productId') @HttpCode(200)
  block(@CurrentUser() u: UserDocument, @Param('productId', IdPipe) id: string, @Body() dto: BlockDatesDto) { return this.products.blockDates(u, id, dto); }
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(@InjectModel(Category.name) private model: Model<Category>, @InjectModel(Product.name) private products: Model<Product>, private service: ProductsService, private audit: AuditService) {}
  @Public() @Get() list() { return this.service.listCategories(); }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Get('all') all() { return this.service.listCategories(true); }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Post()
  async create(@CurrentUser() u: UserDocument, @Body() dto: CategoryDto) {
    const c = await this.model.create({ ...dto, slug: slugify(dto.name) });
    await this.audit.record(u, 'CATEGORY_CREATED', 'Category', c._id, { name: c.name });
    return c;
  }
  /** The slug stays the same on rename so existing links keep working. */
  @ApiBearerAuth() @Roles(Role.ADMIN) @Patch(':id')
  async update(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: UpdateCategoryDto) {
    const c = await this.model.findByIdAndUpdate(id, dto, { new: true, runValidators: true });
    if (!c) throw new NotFoundException('Category not found');
    await this.audit.record(u, 'CATEGORY_UPDATED', 'Category', id, { ...dto });
    return c;
  }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Delete(':id')
  async remove(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) {
    if (await this.products.exists({ category: id })) throw new ConflictException('This category has products. Hide it instead.');
    await this.model.deleteOne({ _id: id });
    await this.audit.record(u, 'CATEGORY_DELETED', 'Category', id);
    return { ok: true };
  }
}

@Global()
@Module({ controllers: [ProductsController, AvailabilityController, CategoriesController], providers: [ProductsService, AvailabilityService], exports: [AvailabilityService] })
export class CatalogModule {}
