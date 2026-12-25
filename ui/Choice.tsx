import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

type Option = { value: string; label: string; detail?: string };
type Props = {
  label: string;
  groups: { title?: string; options: Option[] }[];
  value: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  onChange: (value: string) => void;
};

function Caption({ option }: { option: Option }) {
  return (
    <span className="choiceCaption">
      <span className="cut">{option.label}</span>
      {option.detail && <span className="choiceDetail">{option.detail}</span>}
    </span>
  );
}

export function Choice({
  label,
  groups,
  value,
  placeholder,
  disabled,
  compact,
  onChange,
}: Props) {
  const items = groups.flatMap((group) => group.options);
  const current = items.find((item) => item.value === value);
  return (
    <Select.Root
      value={value}
      disabled={disabled || !items.length}
      onValueChange={onChange}
    >
      <Select.Trigger
        aria-label={label}
        className={compact ? "choice compact" : "choice"}
        title={
          current
            ? [current.label, current.detail].filter(Boolean).join(" · ")
            : placeholder
        }
      >
        <Select.Value placeholder={placeholder}>
          {current && <Caption option={current} />}
        </Select.Value>
        <Select.Icon asChild>
          <ChevronDown />
        </Select.Icon>
      </Select.Trigger>
      {/* Keep the popper in the desktop subtree to inherit its theme. */}
      <Select.Content
        className="choiceMenu"
        position="popper"
        align="end"
        collisionPadding={10}
        sideOffset={5}
        aria-label={label}
      >
        <Select.ScrollUpButton className="choiceScroll">
          <ChevronUp />
        </Select.ScrollUpButton>
        <Select.Viewport className="choiceViewport">
          {groups.map(
            ({ title, options }) =>
              options.length > 0 && (
                <Select.Group key={title ?? label}>
                  {title && (
                    <Select.Label className="choiceGroup">{title}</Select.Label>
                  )}
                  {options.map((option) => (
                    <Select.Item
                      key={option.value}
                      value={option.value}
                      textValue={option.label}
                      className="choiceItem"
                    >
                      <Select.ItemText>
                        <Caption option={option} />
                      </Select.ItemText>
                      <Select.ItemIndicator asChild>
                        <Check />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Group>
              ),
          )}
        </Select.Viewport>
        <Select.ScrollDownButton className="choiceScroll">
          <ChevronDown />
        </Select.ScrollDownButton>
      </Select.Content>
    </Select.Root>
  );
}
