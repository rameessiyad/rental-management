"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  categorySchema,
  type CategoryData,
  type CategoryInput,
  type CategorySummary,
} from "@rental/shared";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/components/common/form-dialog";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { api } from "@/lib/api-client";
import { useSubmit } from "@/lib/use-submit";

interface CategoryDialogProps {
  category: CategorySummary | null;
  /** Possible parents: everything except the category and its descendants. */
  parents: CategorySummary[];
  onClose: () => void;
  onSaved: () => void;
}

export function CategoryDialog({ category, parents, onClose, onSaved }: CategoryDialogProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CategoryInput, unknown, CategoryData>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? "",
      code: category?.code ?? "",
      description: category?.description ?? "",
      parentId: category?.parentId ?? "",
    },
  });
  const { failure, send } = useSubmit(setError);

  const submit = handleSubmit((values) =>
    send(
      () =>
        category
          ? api("PATCH", `/equipment-categories/${category.id}`, values)
          : api("POST", "/equipment-categories", values),
      category ? "Category saved" : "Category created",
      () => {
        onSaved();
        onClose();
      },
    ),
  );

  return (
    <FormDialog
      title={category ? "Edit category" : "Add category"}
      description="Group equipment the way your business thinks about it."
      submitLabel={category ? "Save changes" : "Add category"}
      pending={isSubmitting}
      failure={failure}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="name"
        label="Category name"
        error={errors.name?.message}
        {...register("name")}
      />
      <TextField
        id="code"
        label="Category code"
        error={errors.code?.message}
        {...register("code")}
      />
      <SelectField
        id="parentId"
        label="Parent category (optional)"
        placeholder="None"
        options={parents.map((parent) => [parent.id, parent.name])}
        error={errors.parentId?.message}
        {...register("parentId")}
      />
      <TextareaField
        id="description"
        label="Description"
        error={errors.description?.message}
        {...register("description")}
      />
    </FormDialog>
  );
}
