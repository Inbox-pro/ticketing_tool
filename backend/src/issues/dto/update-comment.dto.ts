import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class UpdateCommentDto {
  @Transform(({ obj, key }) => obj[key])
  @IsString()
  @Matches(/\S/, { message: 'Comment content must not be blank.' })
  content!: string;
}
