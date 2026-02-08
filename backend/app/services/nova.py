"""
Nova AI Service
Handles all interactions with Amazon Nova models via AWS Bedrock
Uses the correct Messages API format for Nova models.

Models used:
- Nova Lite (amazon.nova-lite-v1:0): Fast text + image understanding
- Nova Pro (amazon.nova-pro-v1:0): Higher quality image description
- Nova Sonic (amazon.nova-sonic-v1:0): Speech (requires bidirectional streaming)

With intelligent fallback responses when AWS is not configured.
"""

import json
import re
from typing import Optional

from app.config import get_settings

settings = get_settings()


class NovaService:
    """Service for interacting with Amazon Nova AI models via Bedrock"""

    def __init__(self):
        self.aws_configured = bool(
            settings.aws_access_key_id and settings.aws_secret_access_key
        )
        self.bedrock = None

        if self.aws_configured:
            try:
                import boto3
                from botocore.config import Config

                config = Config(
                    region_name=settings.aws_region,
                    retries={"max_attempts": 1, "mode": "standard"},
                )
                self.bedrock = boto3.client(
                    "bedrock-runtime",
                    config=config,
                    aws_access_key_id=settings.aws_access_key_id,
                    aws_secret_access_key=settings.aws_secret_access_key,
                )
            except Exception as e:
                print(f"Failed to initialize Bedrock client: {e}")
                self.aws_configured = False

    def _invoke_text(self, prompt: str, max_tokens: int = 200, temperature: float = 0.1) -> str:
        """Invoke Nova Lite with text-only input using Messages API format"""
        body = json.dumps({
            "schemaVersion": "messages-v1",
            "messages": [
                {
                    "role": "user",
                    "content": [{"text": prompt}],
                }
            ],
            "inferenceConfig": {
                "maxTokens": max_tokens,
                "temperature": temperature,
            },
        })

        response = self.bedrock.invoke_model(
            modelId=settings.nova_lite_model_id,
            contentType="application/json",
            accept="application/json",
            body=body,
        )

        result = json.loads(response["body"].read())
        return result["output"]["message"]["content"][0]["text"]

    def _invoke_image(
        self, image_base64: str, prompt: str, max_tokens: int = 500, temperature: float = 0.3
    ) -> str:
        """Invoke Nova Pro with image + text input using Messages API format"""
        body = json.dumps({
            "schemaVersion": "messages-v1",
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "image": {
                                "format": "png",
                                "source": {
                                    "bytes": image_base64,
                                },
                            },
                        },
                        {"text": prompt},
                    ],
                }
            ],
            "inferenceConfig": {
                "maxTokens": max_tokens,
                "temperature": temperature,
            },
        })

        response = self.bedrock.invoke_model(
            modelId=settings.nova_pro_model_id,
            contentType="application/json",
            accept="application/json",
            body=body,
        )

        result = json.loads(response["body"].read())
        return result["output"]["message"]["content"][0]["text"]

    # ── Intent Parsing ──────────────────────────────────────────

    async def parse_intent(self, command: str) -> dict:
        """Parse user intent from voice command"""
        if self.bedrock:
            try:
                return await self._parse_intent_nova(command)
            except Exception as e:
                print(f"Nova parse_intent error: {e}")

        return self._parse_intent_local(command)

    async def _parse_intent_nova(self, command: str) -> dict:
        """Parse intent using Nova Lite"""
        prompt = (
            "Parse this voice command for a web accessibility assistant.\n"
            "Return ONLY valid JSON with these fields:\n"
            '- action: one of "describe_page", "read_content", "click_element", '
            '"fill_form", "navigate", "scroll", "list_elements", "search", '
            '"agent_task", "agent_research", "go_back", "go_forward", "help"\n'
            '  Use "agent_research" for questions/lookups that need web research '
            '(e.g. "what is...", "look up...", "weather in...", "price of...").\n'
            '  Use "agent_task" for multi-step tasks on the current page '
            '(e.g. "login and fill the form", "add to cart and checkout").\n'
            "- target: (optional) the target element, search query, or research question\n"
            "- data: (optional) object with form data\n"
            "- confidence: number between 0 and 1\n\n"
            f'Command: "{command}"\nJSON:'
        )

        output = self._invoke_text(prompt, max_tokens=200, temperature=0.1)

        # Extract JSON from response (Nova may include extra text)
        json_match = re.search(r"\{.*\}", output, re.DOTALL)
        if json_match:
            return json.loads(json_match.group())

        return self._parse_intent_local(command)

    def _parse_intent_local(self, command: str) -> dict:
        """Local fallback intent parsing with broad natural language matching"""
        cmd = command.lower().strip()
        # Strip conversational prefixes
        for prefix in [
            "hey ", "hi ", "ok ", "okay ", "please ", "can you ", "could you ",
            "would you ", "i want you to ", "i need you to ", "help me ",
            "i want to ", "i'd like to ", "go ahead and ", "just ",
        ]:
            if cmd.startswith(prefix):
                cmd = cmd[len(prefix):]
        for suffix in [" please", " for me", " now"]:
            if cmd.endswith(suffix):
                cmd = cmd[: -len(suffix)]
        cmd = cmd.strip()

        # Describe page
        if any(w in cmd for w in [
            "describe", "what is this", "what's this", "where am i",
            "what page", "what website", "what site", "what do i see",
            "what's on this", "what is on this", "summarize", "summary",
            "overview", "tell me about this", "what am i looking at",
        ]):
            return {"action": "describe_page", "confidence": 0.9}

        # Read content
        if any(w in cmd for w in [
            "read", "what does it say", "what does this say",
            "read aloud", "read out", "read to me", "speak the text",
            "tell me what it says",
        ]):
            return {"action": "read_content", "confidence": 0.9}

        # List elements
        if any(w in cmd for w in [
            "list", "what buttons", "what links", "what elements",
            "what can i click", "what can i do", "what's available",
            "show me everything", "what options", "what are my options",
            "show me the buttons", "show me the links", "what actions",
        ]):
            return {"action": "list_elements", "confidence": 0.9}

        # Agent research (server-side — questions, lookups, weather, prices)
        if (
            cmd.startswith("research ")
            or cmd.startswith("look up ")
            or cmd.startswith("what is ")
            or cmd.startswith("what's ")
            or cmd.startswith("who is ")
            or cmd.startswith("when is ")
            or cmd.startswith("when did ")
            or "find information about" in cmd
            or "check the weather" in cmd
            or "weather in " in cmd
            or "what's the price of" in cmd
            or "what is the price of" in cmd
            or "how much does" in cmd
            or "how much is" in cmd
            or "latest news about" in cmd
            or "look up information" in cmd
        ):
            return {"action": "agent_research", "target": cmd, "confidence": 0.85}

        # Search (on the current page)
        if any(w in cmd for w in ["search", "look for", "find me"]) or cmd.startswith("find "):
            target = self._extract_target(
                cmd, ["search for", "search", "look for", "find me", "find"]
            )
            return {"action": "search", "target": target, "confidence": 0.85}

        # Agent task (in-browser multi-step agent)
        if " and then " in cmd or " then " in cmd:
            return {"action": "agent_task", "confidence": 0.8}

        # Go back / forward
        if cmd in ("back", "go back") or "previous page" in cmd or "go back" in cmd:
            return {"action": "go_back", "confidence": 0.9}
        if cmd in ("forward", "go forward") or "next page" in cmd or "go forward" in cmd:
            return {"action": "go_forward", "confidence": 0.9}

        # Scroll
        if any(w in cmd for w in [
            "scroll", "move down", "move up", "page down", "page up",
            "go down", "go up", "top of page", "bottom of page",
        ]) or cmd in ("down", "up", "top", "bottom"):
            direction = "down"
            if "up" in cmd or cmd == "up" or cmd == "top":
                direction = "up"
            elif "top of" in cmd:
                direction = "top"
            elif "bottom" in cmd:
                direction = "bottom"
            return {"action": "scroll", "target": direction, "confidence": 0.9}

        # Fill form
        if any(w in cmd for w in [
            "fill", "autofill", "auto fill", "complete the form", "fill in", "fill out",
        ]):
            return {"action": "fill_form", "confidence": 0.7}

        # Navigate
        if any(w in cmd for w in ["go to", "navigate", "open", "take me to", "visit", "load"]):
            target = self._extract_target(
                cmd, ["go to", "navigate to", "open", "take me to", "visit", "load"]
            )
            return {"action": "navigate", "target": target, "confidence": 0.8}

        # Click (explicit)
        if any(w in cmd for w in [
            "click", "press", "tap", "hit", "select", "choose", "pick", "activate",
        ]):
            target = self._extract_target(
                cmd, ["click on", "click", "press", "tap", "hit", "select", "choose", "pick", "activate"]
            )
            return {"action": "click_element", "target": target, "confidence": 0.8}

        # Type / enter
        if any(w in cmd for w in ["type", "enter", "write", "input"]):
            return {"action": "fill_form", "confidence": 0.7}

        # Smart default: treat as click target
        cleaned = re.sub(r"^(the|a|an)\s+", "", cmd).strip()
        if 0 < len(cleaned) < 50:
            return {"action": "click_element", "target": cleaned, "confidence": 0.5}

        return {"action": "help", "confidence": 0.3}

    def _extract_target(self, cmd: str, keywords: list) -> str:
        """Extract target from command after keyword"""
        for kw in keywords:
            if kw in cmd:
                target = cmd.split(kw)[-1].strip()
                target = re.sub(r"^(the|a|an|on|button|link)\s+", "", target, flags=re.I)
                return target.strip()
        return ""

    # ── Text Summarization ──────────────────────────────────────

    async def summarize_text(self, text: str) -> str:
        """Summarize page text using Nova Lite"""
        if self.bedrock:
            try:
                prompt = (
                    "Summarize the following webpage text in 2-3 concise sentences "
                    "for a visually impaired user. Focus on the main topic and key information.\n\n"
                    f"Text:\n{text[:4000]}\n\nSummary:"
                )
                return self._invoke_text(prompt, max_tokens=300, temperature=0.3)
            except Exception as e:
                print(f"Nova summarize_text error: {e}")

        # Fallback: return first 300 characters
        fallback = text[:300].strip()
        if len(text) > 300:
            fallback += "..."
        return fallback

    # ── Image Description ───────────────────────────────────────

    async def describe_image(self, image_base64: str, prompt: str) -> str:
        """Describe an image using Nova Pro (multimodal)"""
        if self.bedrock:
            try:
                return self._invoke_image(image_base64, prompt)
            except Exception as e:
                print(f"Nova describe_image error: {e}")

        return self._describe_image_fallback()

    def _describe_image_fallback(self) -> str:
        return (
            "This appears to be a webpage. I can see various elements including "
            "text content, navigation links, and interactive buttons. "
            "Use 'list buttons' to hear available controls, or 'read content' "
            "to hear the main text."
        )

    async def extract_content(self, image_base64: str, prompt: str) -> str:
        """Extract text content from page screenshot"""
        if self.bedrock:
            try:
                full_prompt = f"{prompt}\n\nFocus on main article text, skip navigation and ads."
                return self._invoke_image(image_base64, full_prompt, max_tokens=1000)
            except Exception as e:
                print(f"Nova extract_content error: {e}")

        return "Content extraction requires Nova AI. Please read the page directly."

    async def get_interactive_elements(self, image_base64: str, prompt: str) -> list:
        """Identify interactive elements on page"""
        if self.bedrock:
            try:
                elements_prompt = (
                    f"{prompt}\n"
                    "Return ONLY a JSON array of objects with: "
                    'type (button|link|input), label, position (top|middle|bottom).\n'
                    "JSON array:"
                )
                output = self._invoke_image(
                    image_base64, elements_prompt, max_tokens=1000, temperature=0.1
                )
                json_match = re.search(r"\[.*\]", output, re.DOTALL)
                if json_match:
                    return json.loads(json_match.group())
            except Exception as e:
                print(f"Nova get_elements error: {e}")

        return []

    # ── Speech (Nova Sonic) ─────────────────────────────────────
    # Nova Sonic requires InvokeModelWithBidirectionalStream
    # which needs WebSocket-style streaming. For the extension,
    # we use the browser's Web Speech API (SpeechRecognition +
    # SpeechSynthesis) instead. These methods are kept as stubs.

    async def text_to_speech(self, text: str) -> bytes:
        """TTS - browser Web Speech API is used instead"""
        raise Exception("TTS handled by browser SpeechSynthesis API")

    async def speech_to_text(self, audio_data: bytes) -> str:
        """STT - browser Web Speech API is used instead"""
        raise Exception("STT handled by browser SpeechRecognition API")

    # ── Multi-Step Task Planning ────────────────────────────────

    async def plan_task(self, task: str, page_context: Optional[dict]) -> list:
        """Plan multi-step task execution"""
        if self.bedrock:
            try:
                context = ""
                if page_context:
                    context = f"\nCurrent page: {page_context.get('url', 'unknown')}"

                prompt = (
                    f"Plan steps to complete this web task:{context}\n"
                    f'Task: "{task}"\n'
                    "Return ONLY a JSON array of step objects with: "
                    "action, target, value (optional), description.\n"
                    "JSON array:"
                )

                output = self._invoke_text(prompt, max_tokens=500, temperature=0.2)

                json_match = re.search(r"\[.*\]", output, re.DOTALL)
                if json_match:
                    return json.loads(json_match.group())
            except Exception as e:
                print(f"Nova plan_task error: {e}")

        return self._plan_task_local(task, page_context)

    def _plan_task_local(self, task: str, page_context: Optional[dict]) -> list:
        """Local fallback for task planning"""
        task_lower = task.lower()
        steps = []

        if "add to cart" in task_lower and "checkout" in task_lower:
            steps = [
                {"action": "click_element", "target": "add to cart", "description": "Click the add to cart button"},
                {"action": "click_element", "target": "cart", "description": "Open the shopping cart"},
                {"action": "click_element", "target": "checkout", "description": "Proceed to checkout"},
            ]
        elif "add to cart" in task_lower:
            steps = [
                {"action": "click_element", "target": "add to cart", "description": "Click the add to cart button"},
            ]
        elif "checkout" in task_lower:
            steps = [
                {"action": "click_element", "target": "cart", "description": "Open shopping cart"},
                {"action": "click_element", "target": "checkout", "description": "Proceed to checkout"},
            ]
        elif "login" in task_lower or "sign in" in task_lower:
            steps = [
                {"action": "click_element", "target": "login", "description": "Click login button"},
                {"action": "fill_form", "description": "Fill in credentials"},
                {"action": "click_element", "target": "submit", "description": "Submit the form"},
            ]
        elif "sign up" in task_lower or "register" in task_lower:
            steps = [
                {"action": "click_element", "target": "sign up", "description": "Click sign up button"},
                {"action": "fill_form", "description": "Fill in registration details"},
                {"action": "click_element", "target": "submit", "description": "Submit registration"},
            ]
        elif "search" in task_lower:
            query = task_lower.split("search")[-1].strip().strip("for").strip()
            steps = [
                {"action": "click_element", "target": "search", "description": "Click search field"},
                {"action": "fill_form", "data": {"search": query}, "description": f"Type '{query}'"},
                {"action": "click_element", "target": "search button", "description": "Submit search"},
            ]
        elif "go to" in task_lower:
            target = task_lower.split("go to")[-1].strip()
            steps = [
                {"action": "navigate", "target": target, "description": f"Navigate to {target}"},
            ]

        if not steps:
            steps = [
                {"action": "help", "description": f"To complete '{task}', try: click [button], scroll, describe page, read content"}
            ]

        return steps

    async def execute_action(self, action: dict, page_context: Optional[dict]) -> dict:
        """Prepare action for execution"""
        return {
            "success": True,
            "action": action,
            "message": f"Ready to execute: {action.get('type', 'unknown')}",
        }
