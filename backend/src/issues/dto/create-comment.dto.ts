import { IsEnum, IsOptional } from 'class-validator';
import { CommentType } from '@prisma/client';
import { UpdateCommentDto } from './update-comment.dto.js';

export class CreateCommentDto extends UpdateCommentDto {
  @IsEnum(CommentType)
  @IsOptional()
  type?: CommentType;
}
