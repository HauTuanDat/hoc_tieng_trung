using System;
using UnityEngine;
using UnityEngine.UIElements;

public class Readme : ScriptableObject
{
	[Serializable]
	public class Section
	{
		public string heading;

		public string text;

		public string linkText;

		public string url;
	}

	public StyleSheet commonStyle;

	public StyleSheet darkStyle;

	public StyleSheet lightStyle;

	public Texture2D icon;

	public string title;

	public Section[] sections;

	public bool loadedLayout;
}

