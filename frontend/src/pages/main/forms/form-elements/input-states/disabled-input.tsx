import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export default function DisabledInput() {
  return (
    <Field>
      <FieldLabel className="text-gray-400 dark:text-gray-500">
        اسم المستخدم
      </FieldLabel>
      <Input type="text" defaultValue="1001" disabled />
    </Field>
  );
}
