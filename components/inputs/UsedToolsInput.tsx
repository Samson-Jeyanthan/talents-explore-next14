"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { LEVEL_VALUES } from "@/constants";
import { MdClose } from "react-icons/md";
import { ToolTip } from "../others";

export type ToolDraft = { toolName: string; level: string };

const UsedToolsInput = ({
  fieldChange,
  values,
  draft,
  onDraftChange,
  errors,
}: {
  fieldChange: any;
  values: any;
  draft?: ToolDraft;
  onDraftChange?: Dispatch<SetStateAction<ToolDraft>>;
  errors?: any;
}) => {
  const [localDraft, setLocalDraft] = useState<ToolDraft>({
    toolName: "",
    level: "",
  });
  const tools = draft ?? localDraft;
  const setTools = onDraftChange ?? setLocalDraft;
  const addedTools: ToolDraft[] = values || [];
  const [error, setError] = useState("");
  const hasDraft = !!tools.toolName || !!tools.level;

  const handleOkClick = () => {
    if (!tools.toolName.trim()) {
      setError("Enter a tool name.");
      return;
    }
    const entry = { ...tools, toolName: tools.toolName.trim() };
    fieldChange([...addedTools, entry]);
    setTools({ toolName: "", level: "" });
    setError("");
  };

  const handleToolsDelete = (index: number) => {
    const updatedTools = addedTools.filter(
      (_tool: any, i: number) => i !== index,
    );
    fieldChange(updatedTools);
  };

  const updateTool = (index: number, change: Partial<ToolDraft>) => {
    fieldChange(
      addedTools.map((tool, row) =>
        row === index ? { ...tool, ...change } : tool,
      ),
    );
  };

  const levelPicker = (
    value: string,
    onChange: (value: string) => void,
    label: string,
    name: string,
  ) => (
    <Select
      value={value || "none"}
      name={name}
      onValueChange={(next) => onChange(next === "none" ? "" : next)}
    >
      <SelectTrigger
        aria-label={label}
        className="shad-auth_form_input min-w-0"
      >
        <SelectValue placeholder="Select level (optional)" />
      </SelectTrigger>
      <SelectContent className="shad-auth_form_select_option">
        <SelectItem value="none" className="shad-auth_form_select_item">
          No level (optional)
        </SelectItem>
        {LEVEL_VALUES.map((level) => (
          <SelectItem
            key={level._id}
            value={level._id}
            className="shad-auth_form_select_item"
          >
            {level.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="flex flex-col gap-2">
      <ToolTip
        title="Tools Info"
        description="Tell us which tools you used and your skill level with each. This helps showcase your technical experience and workflow."
      />
      <div className="grid gap-3">
        {addedTools?.map((tool, index) => (
          <div
            key={index}
            className="flex min-w-0 flex-col gap-3 rounded-xl border border-dark-400 bg-dark-300 p-4 text-sm text-light-700"
          >
            <div className="flex items-center justify-between font-medium text-light-900">
              <span>Tool {index + 1}</span>
              <button
                type="button"
                aria-label={`Remove tool ${index + 1}`}
                className="rounded-full p-2 hover:text-primary-500"
                onClick={() => handleToolsDelete(index)}
              >
                <MdClose aria-hidden="true" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                aria-label={`Tool ${index + 1} name`}
                value={tool.toolName}
                onChange={(event) =>
                  updateTool(index, { toolName: event.target.value })
                }
                placeholder="Tool name"
                className="shad-auth_form_input"
                aria-invalid={!!errors?.[index]?.toolName}
              />
              {levelPicker(
                tool.level,
                (level) => updateTool(index, { level }),
                `Tool ${index + 1} level`,
                `tool-${index}-level`,
              )}
            </div>
            {errors?.[index]?.toolName?.message && (
              <p
                role="alert"
                className="text-sm text-red-700 dark:text-red-300"
              >
                {errors[index].toolName.message}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="flex w-full items-center gap-2">
        <Input
          aria-label="Tool name"
          value={tools.toolName}
          onChange={(e) => {
            setError("");
            setTools({
              ...tools,
              toolName: e.target.value,
            });
          }}
          placeholder="Name of the tool used ex - Photoshop"
          className="shad-auth_form_input"
        />

        {levelPicker(
          tools.level,
          (level) => {
            setError("");
            setTools({ ...tools, level });
          },
          "Tool level",
          "draft-tool-level",
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {hasDraft && (
        <p className="text-sm text-light-700">
          This tool has not been added yet. Add it or clear the entry before
          publishing.
        </p>
      )}
      <footer className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="shad-button_primary min-h-11 items-center justify-center rounded-lg px-4 font-semibold !text-white"
          onClick={handleOkClick}
        >
          Add tool
        </button>
        <button
          type="button"
          disabled={!hasDraft}
          className="min-h-11 px-2 text-sm text-light-850 underline underline-offset-4 disabled:opacity-50"
          onClick={() => {
            setTools({ toolName: "", level: "" });
            setError("");
          }}
        >
          Clear tool entry
        </button>
      </footer>
    </div>
  );
};

export default UsedToolsInput;
