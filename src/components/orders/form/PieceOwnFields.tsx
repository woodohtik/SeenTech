import React from 'react';
import { CURTAIN_PIECE } from '../../../utils/curtainCalc';
import { fieldsForGarment, lineTypeOf } from '../../../utils/garmentFields';
import type { FieldSchema } from '../../../types/expansion';
import { CurtainCalculator } from '../CurtainCalculator';
import { SizeMatrixField } from '../SizeMatrixField';
import DynamicOrderItemFields from './DynamicOrderItemFields';

type Item = Record<string, any>;

/** Which of the activity's own parts a piece has -- its fields, its size table, its curtain -- and how many fields are filled. */
export function pieceOwn(item: Item, fields: FieldSchema[], vertical: string | null | undefined) {
  const own = fieldsForGarment(fields, lineTypeOf(item));
  const sizes = vertical === 'specialty_clothing';
  const curtain = vertical === 'furniture' && lineTypeOf(item) === CURTAIN_PIECE;
  const filled = (v: unknown) => v !== undefined && v !== null && v !== '' && v !== false;
  return { any: own.length > 0 || sizes || curtain, sizes, curtain, filled: own.filter((f) => filled(item.attributes?.[f.field_key])).length };
}

/**
 * The activity's own fields for a piece, its size table, its curtain: behind «تفاصيل». Taken out of
 * TailoringOrderForm as they were (seen-order-measure-inline-task.md, phase 2): the piece's row and its card have them.
 */
export function PieceOwnFields({ index, item, fields, vertical, watch, setValue, sizeSettings, curtainHems, fabricWidthCm }: {
  index: number;
  item: Item;
  fields: FieldSchema[];
  vertical: string | null | undefined;
  watch: (name: any) => any;
  setValue: (path: any, value: any, options?: Record<string, boolean>) => void;
  sizeSettings: React.ComponentProps<typeof SizeMatrixField>['settings'];
  curtainHems: React.ComponentProps<typeof CurtainCalculator>['hems'];
  fabricWidthCm: number | null;
}) {
  const { sizes, curtain } = pieceOwn(item, fields, vertical);
  const metres = (meters: number) => {
    setValue(`items.${index}.fabricManual`, true, { shouldDirty: true });
    setValue(`items.${index}.consumedMeters`, meters, { shouldValidate: true, shouldDirty: true });
  };
  return (
    <>
      <DynamicOrderItemFields index={index} fields={fields} watch={watch} setValue={setValue} />
      {sizes && (
        <SizeMatrixField
          index={index}
          value={item.attributes?.size_matrix}
          settings={sizeSettings}
          onChange={(matrix, total, meters) => {
            setValue(`items.${index}.attributes.size_matrix`, matrix, { shouldDirty: true });
            if (total > 0) setValue(`items.${index}.quantity`, total, { shouldValidate: true, shouldDirty: true });
            // The cloth from stock follows the sizes (qty x metres each).
            if (meters > 0 && item.fabricId) metres(meters);
          }}
        />
      )}
      {curtain && (
        <CurtainCalculator
          index={index}
          value={item.attributes?.curtain}
          hems={curtainHems}
          fabricWidthCm={fabricWidthCm}
          onChange={(next) => setValue(`items.${index}.attributes.curtain`, next, { shouldDirty: true })}
          onApplyMeters={metres}
        />
      )}
    </>
  );
}
