import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { NumberField, type NumberFieldProps } from './NumberField';

// Its own file: react-hook-form stays out of the startup chunk. NumberField reaches the sign-in screen through
// IconInput, and with this beside it the whole of react-hook-form came along (the startup budget went red).
/**
 * The same field on a react-hook-form value: the form keeps a number (`emptyAs`, 0 by default,
 * when the field is cleared), the field shows it as above.
 */
export function NumberFieldControl<T extends FieldValues>({ control, name, emptyAs = 0, ...props }: Omit<NumberFieldProps, 'value' | 'onValueChange'> & {
  control: Control<T>;
  name: FieldPath<T>;
  emptyAs?: number | null;
  onValueChange?: (value: number | null) => void;
}) {
  const { onValueChange, ...fieldProps } = props as NumberFieldProps;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <NumberField
          {...fieldProps}
          ref={field.ref}
          name={field.name}
          value={field.value as number | null}
          invalid={fieldProps.invalid ?? !!fieldState.error}
          onValueChange={(n) => { const v = n ?? emptyAs; field.onChange(v); onValueChange?.(v); }}
          onBlur={(e) => { field.onBlur(); fieldProps.onBlur?.(e); }}
        />
      )}
    />
  );
}

export default NumberFieldControl;
