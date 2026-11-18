import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export default function ErrorInput() {
  return (
    <Field>
      <FieldLabel>اسم المستخدم</FieldLabel>
      <Input
        type="text"
        placeholder="أدخل اسم المستخدم"
        aria-invalid="true"
      />
      <FieldError className="text-xs">Clear guidance for users.</FieldError>
    </Field>
  );
}
