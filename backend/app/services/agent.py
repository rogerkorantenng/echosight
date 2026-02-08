"""
Agent Service — In-Browser Agent Loop
Uses Nova Pro (vision) + Nova Lite (reasoning) to power an observe->think->act loop.
The extension captures screenshots and elements, this service decides the next action.

Falls back to local task planning if Nova is unavailable.
"""

import json
import re

from app.services.nova import NovaService


class AgentService:
    """Service for in-browser agent reasoning using Nova Pro + Nova Lite"""

    def __init__(self):
        self.nova = NovaService()

    async def step(
        self,
        task: str,
        screenshot_b64: str,
        elements: list[dict],
        step_number: int,
        history: list[dict],
    ) -> dict:
        """
        Run one step of the in-browser agent loop.

        1. Nova Pro: describe the current page from the screenshot
        2. Nova Lite: reason about the next action to take

        Returns: {action, target, value, done, thought, speak}
        """
        if not self.nova.bedrock or not screenshot_b64:
            return self._fallback_step(task, elements, step_number, history)

        try:
            # Step 1: Nova Pro — describe what's on screen
            page_state = self.nova._invoke_image(
                screenshot_b64,
                "Describe what you see on this webpage concisely. "
                "Focus on: main content area, visible buttons/links, form fields, "
                "navigation elements, and any alerts or modals. Keep it under 200 words.",
                max_tokens=300,
                temperature=0.2,
            )

            # Step 2: Nova Lite — reason about the next action
            elements_summary = self._summarize_elements(elements)
            history_text = self._format_history(history)

            prompt = (
                "You are a web automation agent helping a visually impaired user. "
                f"Task: {task}\n\n"
                f"Current page state: {page_state}\n\n"
                f"Interactive elements on page:\n{elements_summary}\n\n"
                f"Actions taken so far:\n{history_text}\n\n"
                f"Step: {step_number}/10\n\n"
                "Pick ONE action to take next. Return ONLY valid JSON:\n"
                '{"action": "click|type|scroll_down|scroll_up|go_back|done",'
                ' "target": "element text to interact with",'
                ' "value": "text to type (only if action=type)",'
                ' "done": false,'
                ' "thought": "brief reasoning for this action",'
                ' "speak": "short message to tell the user what you are doing"}'
            )

            result_text = self.nova._invoke_text(prompt, max_tokens=300, temperature=0.1)
            return self._parse_agent_response(result_text)

        except Exception as e:
            print(f"AgentService.step error: {e}")
            return self._fallback_step(task, elements, step_number, history)

    def _summarize_elements(self, elements: list[dict]) -> str:
        """Summarize interactive elements for the reasoning prompt"""
        if not elements:
            return "(no interactive elements detected)"

        lines = []
        for i, el in enumerate(elements[:30]):  # Cap at 30 to fit context
            el_type = el.get("type", "unknown")
            el_text = el.get("text", "").strip()
            if el_text:
                lines.append(f"  [{i+1}] {el_type}: \"{el_text}\"")
        return "\n".join(lines) if lines else "(no labeled elements found)"

    def _format_history(self, history: list[dict]) -> str:
        """Format action history for the reasoning prompt"""
        if not history:
            return "(none — this is the first step)"

        lines = []
        for i, entry in enumerate(history):
            action = entry.get("action", "?")
            target = entry.get("target", "")
            speak = entry.get("speak", "")
            lines.append(f"  Step {i+1}: {action} '{target}' — {speak}")
        return "\n".join(lines)

    def _parse_agent_response(self, text: str) -> dict:
        """Extract JSON from Nova's response"""
        json_match = re.search(r"\{.*\}", text, re.DOTALL)
        if json_match:
            try:
                data = json.loads(json_match.group())
                return {
                    "action": data.get("action", "done"),
                    "target": data.get("target", ""),
                    "value": data.get("value", ""),
                    "done": data.get("done", False),
                    "thought": data.get("thought", ""),
                    "speak": data.get("speak", "Working on it..."),
                }
            except json.JSONDecodeError:
                pass

        return {
            "action": "done",
            "target": "",
            "value": "",
            "done": True,
            "thought": "Could not parse agent response",
            "speak": "I had trouble deciding what to do next. Please try again.",
        }

    def _fallback_step(
        self,
        task: str,
        elements: list[dict],
        step_number: int,
        history: list[dict],
    ) -> dict:
        """Fallback when Nova is unavailable — uses simple keyword matching"""
        task_lower = task.lower()

        # If we already have history, check if we should stop
        if step_number > 3:
            return {
                "action": "done",
                "target": "",
                "value": "",
                "done": True,
                "thought": "Fallback: max steps reached without AI",
                "speak": "I've completed what I could. Nova AI is unavailable for full agent mode.",
            }

        # Simple keyword-based action selection
        keywords_to_actions = [
            (["login", "sign in"], "click", "login"),
            (["add to cart"], "click", "add to cart"),
            (["checkout"], "click", "checkout"),
            (["submit", "send"], "click", "submit"),
            (["search"], "click", "search"),
            (["cart", "basket"], "click", "cart"),
            (["sign up", "register"], "click", "sign up"),
        ]

        completed_targets = {h.get("target", "").lower() for h in history}

        for keywords, action, target in keywords_to_actions:
            if any(kw in task_lower for kw in keywords) and target not in completed_targets:
                return {
                    "action": action,
                    "target": target,
                    "value": "",
                    "done": False,
                    "thought": f"Fallback: matched keyword for '{target}'",
                    "speak": f"Trying to {action} {target}",
                }

        return {
            "action": "done",
            "target": "",
            "value": "",
            "done": True,
            "thought": "Fallback: no more actions to take",
            "speak": "Task complete.",
        }
