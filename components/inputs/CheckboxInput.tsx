import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Checkbox } from "../ui/checkbox";

type TInputProps = {
  form: any;
  formLabel?: string;
  inputName: string;
  formDescription?: string;
  data: any[];
};

const CheckboxInput = ({
  form,
  formLabel,
  inputName,
  formDescription,
  data,
}: TInputProps) => {
  return (
    <div className="flex flex-col gap-2">
      {formLabel && (
        <FormLabel className="shad-auth_form_label">{formLabel}</FormLabel>
      )}
      <div className="flex gap-4">
        <FormField
          control={form.control}
          name={inputName}
          render={() => (
            <FormItem className="flex flex-col gap-2">
              <div className="flex-start flex-wrap gap-3">
                {data?.map((item, index) => (
                  <FormField
                    key={index}
                    control={form.control}
                    name={inputName}
                    render={({ field }) => {
                      return (
                        <FormItem
                          key={index}
                          className={`flex min-h-12 items-center gap-3 space-y-0 rounded-xl border-2 px-3 py-2 transition-colors ${
                            field.value === item.id
                              ? "border-primary-500 bg-primary-500/10"
                              : "border-dark-400 bg-dark-250 hover:border-primary-500/60"
                          }`}
                        >
                          <FormControl>
                            <Checkbox
                              className="size-6 rounded-md border-2 border-light-500 bg-dark-250 text-light-900 focus-visible:ring-primary-500 focus-visible:ring-offset-dark-250 data-[state=checked]:border-primary-500 data-[state=checked]:bg-primary-500 data-[state=checked]:text-white"
                              checked={field.value === item.id}
                              onCheckedChange={(checked) => {
                                field.onChange(checked ? item.id : "");
                              }}
                            />
                          </FormControl>
                          <FormLabel className={`cursor-pointer text-sm font-medium ${field.value === item.id ? "text-primary-500" : "text-light-900"}`}>
                            {item.name}
                          </FormLabel>
                        </FormItem>
                      );
                    }}
                  />
                ))}
              </div>
              <FormMessage className="shad-auth_form_message" />
            </FormItem>
          )}
        />
      </div>
      {formDescription && (
        <FormDescription className="mt-2 text-[13px] text-light-600">
          {formDescription}
        </FormDescription>
      )}
    </div>
  );
};

export default CheckboxInput;
