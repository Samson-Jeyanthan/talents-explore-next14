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
}: {
  fieldChange: any;
  values: any;
  draft?: ToolDraft;
  onDraftChange?: Dispatch<SetStateAction<ToolDraft>>;
}) => {
  const [localDraft, setLocalDraft] = useState<ToolDraft>({
    toolName: "",
    level: "",
  });
  const tools = draft ?? localDraft;
  const setTools = onDraftChange ?? setLocalDraft;
  const [addedTools, setAddedTools] = useState(values || []);
  const [error, setError] = useState("");
  const hasDraft = !!tools.toolName || !!tools.level;

  const handleOkClick = () => {
    if (!tools.toolName.trim()) {
      setError("Enter a tool name.");
      return;
    }
    const entry = { ...tools, toolName: tools.toolName.trim() };
    fieldChange([...addedTools, entry]);
    setAddedTools([...addedTools, entry]);
    setTools({ toolName: "", level: "" });
    setError("");
  };

  const handleToolsDelete = (index: number) => {
    const updatedTools = addedTools.filter(
      (_tool: any, i: number) => i !== index
    );
    fieldChange(updatedTools);
    setAddedTools(updatedTools);
  };

  return (
    <div className="flex flex-col gap-2">
      <ToolTip
        title="Tools Info"
        description="Tell us which tools you used and your skill level with each. This helps showcase your technical experience and workflow."
      />
      <div className="flex flex-wrap gap-2">
        {addedTools?.map((tool: any, index: number) => (
          <div
            key={index}
            className="flex w-max items-center justify-between gap-4 rounded-full bg-dark-400 px-3 py-2 text-sm text-light-500"
          >
            <p>
              {tool.toolName}{tool.level ? ` - ${tool.level}` : ""}
            </p>
            <span className="cursor-pointer text-light-500 hover:text-light-900">
              <MdClose onClick={() => handleToolsDelete(index)} />
            </span>
          </div>
        ))}
      </div>
      <div className="flex w-full items-center gap-2">
        <Input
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

        <Select
          value={tools.level as string}
          onValueChange={(_id: string) => {
            setError("");
            setTools({
              ...tools,
              level: _id,
            });
          }}
        >
          <SelectTrigger className="flex-between shad-auth_form_input">
            {LEVEL_VALUES?.find((level) => level._id === tools.level)?.name || (
              <SelectValue />
            )}

            {!tools.level && (
              <p className="flex w-full items-start text-light-500">
                Select level
              </p>
            )}
          </SelectTrigger>
          <SelectContent className="shad-auth_form_select_option">
            {LEVEL_VALUES?.length > 0 &&
              LEVEL_VALUES?.map((level) => (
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
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>
      )}
      {hasDraft && (
        <p className="text-sm text-light-700">
          This tool has not been added yet. Add it or clear the entry before publishing.
        </p>
      )}
      <footer className="flex flex-wrap items-center gap-3">
        <button type="button" className="shad-button_primary min-h-11 items-center justify-center rounded-lg px-4 font-semibold !text-white" onClick={handleOkClick}>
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
