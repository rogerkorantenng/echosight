"""
Nova Act Service — Server-Side Agent
Uses the nova-act SDK with a headless Playwright browser for tasks that
don't need the user's current browser session: research, lookups, scraping.

Falls back to a simple explanation when nova-act is not installed or fails.
"""

import asyncio
from typing import Optional


class NovaActService:
    """Service for running server-side research tasks using Nova Act"""

    def __init__(self):
        self._nova_act_available = False
        try:
            import nova_act  # noqa: F401
            self._nova_act_available = True
        except ImportError:
            print("nova-act not installed — server-side agent disabled. pip install nova-act")

    async def research(self, task: str, starting_url: Optional[str] = None) -> dict:
        """
        Run a research task in a headless browser using Nova Act.

        Args:
            task: Natural language description of the research task
            starting_url: Optional URL to start from (defaults to Google)

        Returns:
            {success, result, url}
        """
        if not self._nova_act_available:
            return self._fallback_response(task)

        try:
            return await self._run_nova_act(task, starting_url)
        except Exception as e:
            print(f"NovaActService.research error: {e}")
            return {
                "success": False,
                "result": f"Research failed: {str(e)}",
                "url": starting_url or "",
            }

    async def _run_nova_act(self, task: str, starting_url: Optional[str]) -> dict:
        """Execute nova-act in a thread to avoid blocking the event loop"""
        from nova_act import NovaAct

        url = starting_url or "https://www.google.com"

        def _execute():
            with NovaAct(starting_page=url, headless=True) as agent:
                result = agent.act(task)

                # Extract useful data from the result
                result_text = ""
                if hasattr(result, "extracted_text") and result.extracted_text:
                    result_text = result.extracted_text
                elif hasattr(result, "page_text") and result.page_text:
                    result_text = result.page_text[:2000]
                elif hasattr(result, "response") and result.response:
                    result_text = str(result.response)

                return {
                    "success": getattr(result, "success", True),
                    "result": result_text or "Task completed but no text was extracted.",
                    "url": agent.page.url,
                }

        # Run synchronous nova-act in a thread pool
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, _execute)

    def _fallback_response(self, task: str) -> dict:
        """Fallback when nova-act is not available"""
        return {
            "success": False,
            "result": (
                f"I cannot research '{task}' right now because the Nova Act SDK "
                "is not installed on the server. The server-side agent requires "
                "the nova-act package. Please ask the administrator to install it."
            ),
            "url": "",
        }
